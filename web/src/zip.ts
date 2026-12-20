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

function shouldExtractEntry(path: string): boolean {
  const lower = path.toLowerCase();
  if (!lower || lower.endsWith("/")) return false;
  if (lower.startsWith("__macosx/") || lower.includes("/__macosx/")) return false;
  const name = lower.split("/").pop() ?? lower;
  return (
    name === "oto.ini" ||
    name === "prefix.map" ||
    name === "character.yaml" ||
    name === "character.yml" ||
    name === "character.txt" ||
    lower.endsWith(".frq") ||
    lower.endsWith(".wav") ||
    /\.(png|jpe?g|webp|bmp)$/i.test(lower)
  );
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

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("このブラウザは ZIP の自動展開（DecompressionStream）に対応していません。フォルダを解凍して読み込んでください。");
  }
  // ArrayBuffer を切り出して Blob へ渡す
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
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

export async function extractVoicePackZip(
  zipFile: File,
  onProgress?: (current: number, total: number) => void,
): Promise<File[]> {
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

  interface CdEntry {
    path: string;
    method: number;
    compressedSize: number;
    localHeaderOffset: number;
  }

  const targets: CdEntry[] = [];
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

    if (shouldExtractEntry(normalizedPath)) {
      targets.push({
        path: normalizedPath,
        method,
        compressedSize,
        localHeaderOffset,
      });
    }

    ptr += 46 + nameLen + extraLen + commentLen;
  }

  const results: (File | null)[] = new Array(targets.length).fill(null);
  const ZIP_CONCURRENCY = 16;
  let nextIdx = 0;
  let doneCount = 0;

  const extractWorker = async (): Promise<void> => {
    while (true) {
      const i = nextIdx++;
      if (i >= targets.length) break;
      const entry = targets[i];

      const lh = entry.localHeaderOffset;
      if (lh + 30 <= bytes.byteLength && view.getUint32(lh, true) === LOCAL_SIG) {
        const localNameLen = view.getUint16(lh + 26, true);
        const localExtraLen = view.getUint16(lh + 28, true);
        const dataStart = lh + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + entry.compressedSize;
        if (dataEnd <= bytes.byteLength) {
          const slice = bytes.subarray(dataStart, dataEnd);
          if (entry.method === 0) {
            results[i] = toVirtualFile(entry.path, slice, false);
          } else if (entry.method === 8) {
            const outBytes = await inflateRaw(slice);
            results[i] = toVirtualFile(entry.path, outBytes, true);
          }
        }
      }

      doneCount++;
      if (onProgress && (doneCount % 25 === 0 || doneCount === targets.length)) {
        onProgress(doneCount, targets.length);
      }
    }
  };

  const workers: Promise<void>[] = [];
  const workerCount = Math.min(ZIP_CONCURRENCY, targets.length);
  for (let w = 0; w < workerCount; w++) {
    workers.push(extractWorker());
  }
  await Promise.all(workers);

  const files = results.filter((f): f is File => f !== null);

  if (files.length === 0) {
    throw new Error("ZIP 内に読み込める音源ファイル（oto.ini / .wav / .frq など）が見つかりませんでした。");
  }

  return files;
}
