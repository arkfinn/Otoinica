import initWasm, { analyze_voice_pack_bin } from "../pkg/analyzer_wasm";
import type { AnalysisOutput, WorkerRequest, WorkerResponse } from "./types";
import {
  extractVoicePackForAnalysis,
  HEADER_SLICE_BYTES,
  isTargetConfigFile,
  MAX_WAV_DSP_BYTES,
  selectRepresentativeWavs,
  type FileSpan,
} from "./zip";

declare global {
  // スタンドアロン単一HTMLビルド時にインライン注入されるWasmバイナリ
  // eslint-disable-next-line no-var
  var __OTOINICA_WASM_BASE64__: string | undefined;
}

let wasmReadyPromise: Promise<void> | null = null;

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function ensureWasm(): Promise<void> {
  if (!wasmReadyPromise) {
    const inlineBase64 = globalThis.__OTOINICA_WASM_BASE64__;
    if (inlineBase64 && inlineBase64.length > 0) {
      const wasmBytes = decodeBase64ToBytes(inlineBase64);
      wasmReadyPromise = initWasm({ module_or_path: wasmBytes }).then(() => undefined);
    } else {
      wasmReadyPromise = initWasm().then(() => undefined);
    }
  }
  return wasmReadyPromise;
}

function normalizePath(file: File): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  const raw = rel && rel.length > 0 ? rel : file.name;
  return raw.replace(/\\/g, "/").replace(/^\/+/, "");
}

const INITIAL_HEADER_SLICE_BYTES = 4096; // 通常PCM WAVは4KBで十分（非標準チャンク付きのみ64KBへフォールバック）

/**
 * 先頭スライスに fmt / data チャンクが揃っているか簡易判定する。
 * RIFF/WAVE でない破損ファイルは無駄な再読込を避けるため true（再試行不要）を返す。
 */
function hasCompleteWavHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return true;
  if (
    bytes[0] !== 0x52 || bytes[1] !== 0x49 || bytes[2] !== 0x46 || bytes[3] !== 0x46 || // "RIFF"
    bytes[8] !== 0x57 || bytes[9] !== 0x41 || bytes[10] !== 0x56 || bytes[11] !== 0x45 // "WAVE"
  ) {
    return true;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  let foundFmt = false;
  let foundData = false;

  while (pos + 8 <= bytes.byteLength) {
    const id0 = bytes[pos];
    const id1 = bytes[pos + 1];
    const id2 = bytes[pos + 2];
    const id3 = bytes[pos + 3];
    const chunkSize = view.getUint32(pos + 4, true);
    const payloadStart = pos + 8;

    if (id0 === 0x66 && id1 === 0x6d && id2 === 0x74 && id3 === 0x20) { // "fmt "
      if (payloadStart + 16 > bytes.byteLength) return false;
      foundFmt = true;
    } else if (id0 === 0x64 && id1 === 0x61 && id2 === 0x74 && id3 === 0x61) { // "data"
      foundData = true;
      if (foundFmt) return true;
    }

    const step = chunkSize + (chunkSize & 1);
    const next = payloadStart + step;
    if (next <= pos || next > bytes.byteLength) return false;
    pos = next;
  }

  return foundFmt && foundData;
}

function post(msg: WorkerResponse): void {
  self.postMessage(msg);
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (req.type !== "analyze" && req.type !== "analyzeZip") return;

  const t0 = performance.now();
  try {
    post({ type: "progress", stage: "Wasmエンジン初期化中..." });
    await ensureWasm();

    let flatBytes: Uint8Array;
    let spans: FileSpan[];
    let imageFiles: File[] | undefined;

    if (req.type === "analyzeZip") {
      const kind = /\.uar$/i.test(req.zipFile.name) ? "UAR" : "ZIP";
      post({ type: "progress", stage: `${kind} を展開中...` });
      const payload = await extractVoicePackForAnalysis(
        req.zipFile,
        req.wavSampleLimitPerEmotion,
        (current, total) => {
          post({
            type: "progress",
            stage: `${kind} を展開中...`,
            current,
            total,
          });
        },
      );
      flatBytes = payload.flatBytes;
      spans = payload.spans;
      imageFiles = payload.imageFiles;
    } else {
      const configFiles: { file: File; path: string }[] = [];
      const wavFiles: { file: File; path: string }[] = [];

      for (const file of req.files) {
        const path = normalizePath(file);
        const lower = path.toLowerCase();
        if (lower.endsWith(".wav")) {
          wavFiles.push({ file, path });
        } else if (isTargetConfigFile(lower)) {
          configFiles.push({ file, path });
        }
      }

      const sampledSet = selectRepresentativeWavs(
        wavFiles,
        req.wavSampleLimitPerEmotion,
      );

      const targets: { file: File; path: string; headerOnly: boolean }[] = [
        ...configFiles.map((c) => ({ ...c, headerOnly: false })),
        ...wavFiles.map((w) => ({
          ...w,
          headerOnly: !sampledSet.has(w.path),
        })),
      ];

      const total = targets.length;

      // 全ファイルサイズを事前確定し、単一のフラットバッファへ並列直接書き込む（二重コピー排除）。
      // 非抜粋 WAV はまず 4KB だけ読み、fmt/data が収まらないファイルのみ 64KB へフォールバックする。
      const blobs: Blob[] = new Array(total);
      const isHeaderProbe: boolean[] = new Array(total).fill(false);
      spans = new Array(total);
      let offset = 0;

      for (let i = 0; i < total; i++) {
        const item = targets[i];
        const lower = item.path.toLowerCase();
        let blob: Blob = item.file;
        if (lower.endsWith(".wav")) {
          if (item.headerOnly) {
            const probeSize = Math.min(item.file.size, INITIAL_HEADER_SLICE_BYTES);
            blob = item.file.slice(0, probeSize);
            isHeaderProbe[i] = item.file.size > INITIAL_HEADER_SLICE_BYTES;
          } else if (item.file.size > MAX_WAV_DSP_BYTES) {
            blob = item.file.slice(0, MAX_WAV_DSP_BYTES);
          }
        }
        blobs[i] = blob;
        const len = blob.size;
        spans[i] = {
          path: item.path,
          offset,
          length: len,
          headerOnly: item.headerOnly,
        };
        offset += len;
      }

      flatBytes = new Uint8Array(offset);
      const fallbacks = new Map<number, Uint8Array>();
      const IO_CONCURRENCY = 32;
      let nextIdx = 0;
      let doneCount = 0;

      const loadWorker = async (): Promise<void> => {
        while (true) {
          const i = nextIdx++;
          if (i >= total) break;
          const ab = await blobs[i].arrayBuffer();
          const bytes = new Uint8Array(ab);
          const span = spans[i];
          if (isHeaderProbe[i] && !hasCompleteWavHeader(bytes)) {
            const fullHeaderSize = Math.min(targets[i].file.size, HEADER_SLICE_BYTES);
            const fallbackAb = await targets[i].file.slice(0, fullHeaderSize).arrayBuffer();
            fallbacks.set(i, new Uint8Array(fallbackAb));
          } else if (bytes.byteLength <= span.length) {
            // 実読込長が事前サイズと一致する前提で直接書き込み
            flatBytes.set(bytes, span.offset);
            span.length = bytes.byteLength;
          } else {
            flatBytes.set(bytes.subarray(0, span.length), span.offset);
          }
          doneCount++;
          if (doneCount % 40 === 0 || doneCount === total) {
            post({
              type: "progress",
              stage: "音源ファイル読込中...",
              current: doneCount,
              total,
            });
          }
        }
      };

      const workers: Promise<void>[] = [];
      const workerCount = Math.min(IO_CONCURRENCY, total);
      for (let w = 0; w < workerCount; w++) {
        workers.push(loadWorker());
      }
      await Promise.all(workers);

      // 非標準チャンク付き WAV が 1 件以上あった場合のみ flatBytes を再パック
      if (fallbacks.size > 0) {
        let newTotal = 0;
        for (let i = 0; i < total; i++) {
          newTotal += fallbacks.get(i)?.byteLength ?? spans[i].length;
        }
        const rebuilt = new Uint8Array(newTotal);
        let newOffset = 0;
        for (let i = 0; i < total; i++) {
          const fb = fallbacks.get(i);
          const span = spans[i];
          if (fb) {
            rebuilt.set(fb, newOffset);
            span.offset = newOffset;
            span.length = fb.byteLength;
            newOffset += fb.byteLength;
          } else {
            rebuilt.set(flatBytes.subarray(span.offset, span.offset + span.length), newOffset);
            span.offset = newOffset;
            newOffset += span.length;
          }
        }
        flatBytes = rebuilt;
      }
    }

    post({ type: "progress", stage: "音響解析・構造検証中..." });

    const metaJson = JSON.stringify({
      files: spans,
      selectedEmotion: req.selectedEmotion,
      wavSampleLimitPerEmotion: req.wavSampleLimitPerEmotion,
    });

    const outJson = analyze_voice_pack_bin(metaJson, flatBytes);
    const output = JSON.parse(outJson) as AnalysisOutput;
    const elapsedMs = Math.round(performance.now() - t0);
    post({ type: "result", output, elapsedMs, imageFiles });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : String(err ?? "Unknown worker error");
    post({ type: "error", message });
  }
};
