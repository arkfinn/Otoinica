/**
 * 依存ゼロのブラウザ内 ZIP 展開ユーティリティ（STORE / DEFLATE 対応）。
 * UTAU 配布音源で一般的な Shift-JIS (CP932) ファイル名と UTF-8 フラグ付きファイル名の両方に対応する。
 */

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });
let sjisDecoder: TextDecoder | null = null;
try {
  sjisDecoder = new TextDecoder("shift_jis", { fatal: false });
} catch {
  sjisDecoder = null;
}

function decodeEntryName(bytes: Uint8Array, isUtf8: boolean): string {
  if (isUtf8 || !sjisDecoder) {
    return utf8Decoder.decode(bytes);
  }
  return sjisDecoder.decode(bytes);
}

export const HEADER_SLICE_BYTES = 65536; // 64KB あれば非標準チャンク付きWAVでも十分に検証可能
export const MAX_WAV_DSP_BYTES = 2 * 1024 * 1024; // 抜粋WAVでも最大2MBまでで安全ガード

export interface FileSpan {
  path: string;
  offset: number;
  length: number;
  headerOnly: boolean;
}

export interface ZipAnalysisPayload {
  flatBytes: Uint8Array;
  spans: FileSpan[];
  imageFiles: File[];
}

export function isTargetConfigFile(lowerPath: string): boolean {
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

function isImagePath(lowerPath: string): boolean {
  return /\.(png|jpe?g|webp|bmp)$/i.test(lowerPath);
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
 * パス（ファイル名優先）から簡易的な音階キー（例: "A3", "C#4"）を抽出する。
 * 同一フォルダに多音階が混在している音源でも各音域から均等にサンプリングするために使う。
 */
function extractNoteKey(path: string): string | null {
  const fileName = path.split("/").pop() ?? path;
  const re = /(?:^|[^A-Za-z])([A-Ga-g])([#b]?)([0-8])(?![0-9])/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(fileName)) !== null) {
    const base = match[1].toUpperCase();
    const acc = match[2];
    const octave = match[3];
    const midi =
      (parseInt(octave, 10) + 1) * 12 +
      ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[base] ?? 0) +
      (acc === "#" ? 1 : acc === "b" ? -1 : 0);
    if (midi >= 36 && midi <= 96) {
      return `${base}${acc}${octave}`;
    }
  }
  return null;
}

/**
 * 各表情グループから均等分散で最大 limitPerEmotion 本のWAVを選ぶ。
 * 同一フォルダ内に複数音階（A3/D4/G4/C5など）がある場合は音階ごとにラウンドロビンで選抜する。
 */
export function selectRepresentativeWavs<T extends { path: string }>(
  wavFiles: T[],
  limitPerEmotion: number,
): Set<string> {
  const grouped = new Map<string, T[]>();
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

    const byNote = new Map<string, T[]>();
    for (const item of list) {
      const note = extractNoteKey(item.path);
      if (!note) continue;
      const bucket = byNote.get(note) ?? [];
      bucket.push(item);
      byNote.set(note, bucket);
    }

    if (byNote.size >= 2) {
      const noteBuckets = Array.from(byNote.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, items]) => items);
      let picked = 0;
      let round = 0;
      while (picked < lim) {
        let progressed = false;
        for (const bucket of noteBuckets) {
          if (picked >= lim) break;
          if (round < bucket.length) {
            // 各音階からも偏らないよう均等インデックスで取る
            const idx =
              round === 0
                ? Math.floor(bucket.length / 2)
                : ((round * (bucket.length - 1)) % bucket.length);
            const candidate = bucket[idx];
            if (!selected.has(candidate.path)) {
              selected.add(candidate.path);
              picked++;
              progressed = true;
            }
          }
        }
        if (!progressed) break;
        round++;
      }
      if (picked < lim) {
        for (const item of list) {
          if (picked >= lim) break;
          if (!selected.has(item.path)) {
            selected.add(item.path);
            picked++;
          }
        }
      }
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

function findEocdOffset(view: DataView, byteLength: number): number {
  const minOffset = Math.max(0, byteLength - 65557);
  for (let i = byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      return i;
    }
  }
  return -1;
}

/**
 * DEFLATE(raw) を展開する。maxBytes が指定されている場合はそのバイト数に達した時点で
 * ストリームをキャンセルして以降の展開を打ち切る（headerOnly WAV の高速化）。
 */
async function inflateRaw(compressed: Uint8Array, maxBytes?: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("このブラウザは ZIP の自動展開（DecompressionStream）に対応していません。フォルダを解凍して読み込んでください。");
  }

  const inputStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(compressed);
      controller.close();
    },
  });
  const decompressed = inputStream.pipeThrough(
    new DecompressionStream("deflate-raw") as unknown as TransformStream<Uint8Array, Uint8Array>,
  );

  if (maxBytes == null) {
    const ab = await new Response(decompressed).arrayBuffer();
    return new Uint8Array(ab);
  }

  const reader = decompressed.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const remain = maxBytes - total;
      if (value.byteLength >= remain) {
        chunks.push(value.subarray(0, remain));
        total += remain;
        try {
          await reader.cancel();
        } catch {
          // 打ち切り時のキャンセルエラーは無視
        }
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

function toVirtualFile(path: string, data: Uint8Array, ownBuffer: boolean): File {
  const name = path.split("/").pop() ?? path;
  let buf: ArrayBuffer;
  if (ownBuffer && data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) {
    buf = data.buffer as ArrayBuffer;
  } else {
    buf = new ArrayBuffer(data.byteLength);
    new Uint8Array(buf).set(data);
  }
  const file = new File([buf], name);
  Object.defineProperty(file, "webkitRelativePath", {
    value: path,
    enumerable: true,
    configurable: true,
  });
  return file;
}

/**
 * Worker 専用の高速 ZIP 展開。
 * - 代表サンプル以外の WAV は先頭 HEADER_SLICE_BYTES だけ展開して打ち切る
 * - File オブジェクトの量産を廃止し、解析用 flatBytes と spans を直接構築する
 * - 画像ファイルのみメインスレッドの立ち絵表示・配色抽出用に File として返す
 */
export async function extractVoicePackForAnalysis(
  zipFile: File,
  wavSampleLimitPerEmotion: number,
  onProgress?: (current: number, total: number) => void,
): Promise<ZipAnalysisPayload> {
  const buffer = await zipFile.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  const eocdOffset = findEocdOffset(view, bytes.byteLength);
  if (eocdOffset < 0) {
    throw new Error("有効な ZIP ファイルとして読み込めませんでした。");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset === 0xffffffff) {
    throw new Error("ZIP64（大容量ZIP）にはまだ対応していません。解凍してフォルダから読み込んでください。");
  }

  type EntryKind = "config" | "wav" | "image";
  interface CdEntry {
    path: string;
    lower: string;
    kind: EntryKind;
    method: number;
    compressedSize: number;
    localHeaderOffset: number;
  }

  const configEntries: CdEntry[] = [];
  const wavEntries: CdEntry[] = [];
  const imageEntries: CdEntry[] = [];

  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > bytes.byteLength || view.getUint32(ptr, true) !== CD_SIG) {
      break;
    }
    const flags = view.getUint16(ptr + 8, true);
    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
    const rawName = decodeEntryName(nameBytes, (flags & 0x0800) !== 0);
    const normalizedPath = rawName.replace(/\\/g, "/").replace(/^\/+/, "");
    const lower = normalizedPath.toLowerCase();

    if (lower && !lower.endsWith("/") && !lower.startsWith("__macosx/") && !lower.includes("/__macosx/")) {
      if (lower.endsWith(".wav")) {
        wavEntries.push({
          path: normalizedPath,
          lower,
          kind: "wav",
          method,
          compressedSize,
          localHeaderOffset,
        });
      } else if (isTargetConfigFile(lower)) {
        configEntries.push({
          path: normalizedPath,
          lower,
          kind: "config",
          method,
          compressedSize,
          localHeaderOffset,
        });
      } else if (isImagePath(lower)) {
        imageEntries.push({
          path: normalizedPath,
          lower,
          kind: "image",
          method,
          compressedSize,
          localHeaderOffset,
        });
      }
    }

    ptr += 46 + nameLen + extraLen + commentLen;
  }

  const sampledSet = selectRepresentativeWavs(wavEntries, wavSampleLimitPerEmotion);

  interface TargetEntry {
    entry: CdEntry;
    headerOnly: boolean;
    maxBytes?: number;
  }

  const targets: TargetEntry[] = [
    ...configEntries.map((entry) => ({ entry, headerOnly: false })),
    ...wavEntries.map((entry) => {
      const headerOnly = !sampledSet.has(entry.path);
      return {
        entry,
        headerOnly,
        maxBytes: headerOnly ? HEADER_SLICE_BYTES : MAX_WAV_DSP_BYTES,
      };
    }),
    ...imageEntries.map((entry) => ({ entry, headerOnly: false })),
  ];

  const total = targets.length;
  const extractedData: (Uint8Array | null)[] = new Array(total).fill(null);
  const ZIP_CONCURRENCY = 16;
  let nextIdx = 0;
  let doneCount = 0;

  const extractWorker = async (): Promise<void> => {
    while (true) {
      const i = nextIdx++;
      if (i >= total) break;
      const { entry, maxBytes } = targets[i];

      const lh = entry.localHeaderOffset;
      if (lh + 30 <= bytes.byteLength && view.getUint32(lh, true) === LOCAL_SIG) {
        const localNameLen = view.getUint16(lh + 26, true);
        const localExtraLen = view.getUint16(lh + 28, true);
        const dataStart = lh + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + entry.compressedSize;
        if (dataEnd <= bytes.byteLength) {
          const slice = bytes.subarray(dataStart, dataEnd);
          if (entry.method === 0) {
            extractedData[i] =
              maxBytes != null && slice.byteLength > maxBytes
                ? slice.subarray(0, maxBytes)
                : slice;
          } else if (entry.method === 8) {
            extractedData[i] = await inflateRaw(slice, maxBytes);
          }
        }
      }

      doneCount++;
      if (onProgress && (doneCount % 32 === 0 || doneCount === total)) {
        onProgress(doneCount, total);
      }
    }
  };

  const workers: Promise<void>[] = [];
  const workerCount = Math.min(ZIP_CONCURRENCY, total);
  for (let w = 0; w < workerCount; w++) {
    workers.push(extractWorker());
  }
  await Promise.all(workers);

  const imageFiles: File[] = [];
  let flatTotal = 0;
  let analysisCount = 0;

  for (let i = 0; i < total; i++) {
    const data = extractedData[i];
    if (!data) continue;
    const { entry } = targets[i];
    if (entry.kind === "image") {
      // STORE の場合は元の巨大 ZIP バッファを保持しないようコピーして File 化
      imageFiles.push(toVirtualFile(entry.path, data, entry.method === 8));
    } else {
      flatTotal += data.byteLength;
      analysisCount++;
    }
  }

  if (analysisCount === 0 && imageFiles.length === 0) {
    throw new Error("ZIP 内に読み込める音源ファイル（oto.ini / .wav / .frq など）が見つかりませんでした。");
  }

  const flatBytes = new Uint8Array(flatTotal);
  const spans: FileSpan[] = [];
  let offset = 0;

  for (let i = 0; i < total; i++) {
    const data = extractedData[i];
    if (!data) continue;
    const { entry, headerOnly } = targets[i];
    if (entry.kind === "image") continue;
    flatBytes.set(data, offset);
    spans.push({
      path: entry.path,
      offset,
      length: data.byteLength,
      headerOnly,
    });
    offset += data.byteLength;
    extractedData[i] = null;
  }

  return { flatBytes, spans, imageFiles };
}
