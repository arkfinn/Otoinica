import initWasm, { analyze_voice_pack_bin } from "../pkg/analyzer_wasm";
import type { AnalysisOutput, WorkerRequest, WorkerResponse } from "./types";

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

function isTargetConfigFile(lowerPath: string): boolean {
  const name = lowerPath.split("/").pop() ?? lowerPath;
  return (
    name === "oto.ini" ||
    name === "prefix.map" ||
    name === "character.yaml" ||
    name === "character.yml" ||
    name === "character.txt" ||
    lowerPath.endsWith(".frq")
  );
}

function guessEmotionKey(path: string): string {
  const parts = path.split("/");
  if (parts.length <= 2) return "__root__";
  return parts.slice(0, -1).join("/");
}

function isBreathPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.split("/").some(
    (seg) =>
      seg.includes("breath") ||
      seg.includes("br_") ||
      seg.includes("_br") ||
      seg.includes("ブレス") ||
      seg.includes("語尾息") ||
      seg === "息" ||
      seg.includes("inhale") ||
      seg.includes("exhale") ||
      seg.includes("gasp"),
  );
}

/**
 * 各表情グループから均等分散で最大 limit 本のWAVを選ぶ。
 */
function selectRepresentativeWavs(
  wavFiles: { file: File; path: string }[],
  limitPerEmotion: number,
): Set<string> {
  const grouped = new Map<string, { file: File; path: string }[]>();
  for (const item of wavFiles) {
    if (isBreathPath(item.path)) continue;
    const key = guessEmotionKey(item.path);
    const list = grouped.get(key) ?? [];
    list.push(item);
    grouped.set(key, list);
  }
  const selected = new Set<string>();
  const lim = Math.max(1, limitPerEmotion);
  for (const list of grouped.values()) {
    list.sort((a, b) => a.path.localeCompare(b.path));
    if (list.length <= lim) {
      for (const item of list) selected.add(item.path);
      continue;
    }
    for (let i = 0; i < lim; i++) {
      const idx =
        lim === 1
          ? Math.floor(list.length / 2)
          : Math.round((i * (list.length - 1)) / (lim - 1));
      selected.add(list[idx].path);
    }
  }
  return selected;
}

function post(msg: WorkerResponse): void {
  self.postMessage(msg);
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (req.type !== "analyze") return;

  const t0 = performance.now();
  try {
    post({ type: "progress", stage: "Wasmエンジン初期化中..." });
    await ensureWasm();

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
    const chunks: Uint8Array[] = [];
    const spans: {
      path: string;
      offset: number;
      length: number;
      headerOnly: boolean;
    }[] = [];

    let offset = 0;
    const HEADER_SLICE_BYTES = 65536; // 64KB あれば非標準チャンク付きWAVでも十分に検証可能
    const MAX_WAV_DSP_BYTES = 2 * 1024 * 1024; // 抜粋WAVでも最大2MBまでで安全ガード

    for (let i = 0; i < total; i++) {
      const item = targets[i];
      if (i % 40 === 0 || i === total - 1) {
        post({
          type: "progress",
          stage: "音源ファイル読込中...",
          current: i + 1,
          total,
        });
      }
      const lower = item.path.toLowerCase();
      let blob: Blob = item.file;
      if (lower.endsWith(".wav")) {
        if (item.headerOnly) {
          blob = item.file.slice(0, Math.min(item.file.size, HEADER_SLICE_BYTES));
        } else if (item.file.size > MAX_WAV_DSP_BYTES) {
          blob = item.file.slice(0, MAX_WAV_DSP_BYTES);
        }
      }
      const ab = await blob.arrayBuffer();
      const bytes = new Uint8Array(ab);
      chunks.push(bytes);
      spans.push({
        path: item.path,
        offset,
        length: bytes.byteLength,
        headerOnly: item.headerOnly,
      });
      offset += bytes.byteLength;
    }

    post({ type: "progress", stage: "音響解析・構造検証中..." });
    const flatBytes = new Uint8Array(offset);
    let writePos = 0;
    for (const chunk of chunks) {
      flatBytes.set(chunk, writePos);
      writePos += chunk.byteLength;
    }

    const metaJson = JSON.stringify({
      files: spans,
      selectedEmotion: req.selectedEmotion,
      wavSampleLimitPerEmotion: req.wavSampleLimitPerEmotion,
    });

    const outJson = analyze_voice_pack_bin(metaJson, flatBytes);
    const output = JSON.parse(outJson) as AnalysisOutput;
    const elapsedMs = Math.round(performance.now() - t0);
    post({ type: "result", output, elapsedMs });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : String(err ?? "Unknown worker error");
    post({ type: "error", message });
  }
};
