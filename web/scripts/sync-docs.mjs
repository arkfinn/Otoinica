import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");
const distDir = path.join(webDir, "dist");
const docsDir = path.resolve(webDir, "..", "docs");

if (!fs.existsSync(distDir)) {
  throw new Error(`dist ディレクトリが見つかりません: ${distDir}`);
}

fs.rmSync(docsDir, { recursive: true, force: true });
fs.mkdirSync(docsDir, { recursive: true });
fs.cpSync(distDir, docsDir, { recursive: true });

console.log(`[docs] 同期完了: ${distDir} -> ${docsDir}`);
