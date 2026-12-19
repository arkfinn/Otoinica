import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");
const projectDir = path.resolve(webDir, "..");

const wasmPath = path.join(webDir, "pkg", "analyzer_wasm_bg.wasm");
const workerEntry = path.join(webDir, "src", "worker.ts");
const mainEntry = path.join(webDir, "src", "main.ts");
const outHtmlPath = path.join(projectDir, "Otoinica.html");

function escapeInlineScript(code) {
  return code.replace(/<\/script/gi, "<\\/script");
}

async function buildStandalone() {
  if (!fs.existsSync(wasmPath)) {
    throw new Error(
      `Wasmバイナリが見つかりません: ${wasmPath}\n先に wasm-pack build を実行してください。`,
    );
  }

  console.log("[standalone] Wasmバイナリをbase64エンコード中...");
  const wasmBase64 = fs.readFileSync(wasmPath).toString("base64");

  console.log("[standalone] WorkerをIIFEバンドル中...");
  const workerResult = await esbuild.build({
    entryPoints: [workerEntry],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    write: false,
    define: {
      "import.meta.url": '""',
    },
  });
  const workerJs = `globalThis.__OTOINICA_WASM_BASE64__=${JSON.stringify(wasmBase64)};\n${workerResult.outputFiles[0].text}`;

  console.log("[standalone] Main + CSSをIIFEバンドル中...");
  const tempOutDir = path.join(webDir, ".standalone-tmp");
  fs.rmSync(tempOutDir, { recursive: true, force: true });
  fs.mkdirSync(tempOutDir, { recursive: true });

  await esbuild.build({
    entryPoints: [mainEntry],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    outdir: tempOutDir,
    entryNames: "app",
    define: {
      "import.meta.url": '""',
    },
  });

  const appJs = fs.readFileSync(path.join(tempOutDir, "app.js"), "utf8");
  const cssPath = path.join(tempOutDir, "app.css");
  const appCss = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  const html = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="オトイニカ — UTAU音源フォルダやZIPをブラウザで読み込むだけで、声質紹介カード（PNG）の作成とoto.ini・.frqの配布前チェックができるツール。" />
    <title>オトイニカ</title>
    <style>${appCss}</style>
  </head>
  <body>
    <div id="app"></div>
    <script>globalThis.__OTOINICA_WORKER_CODE__=${escapeInlineScript(JSON.stringify(workerJs))};</script>
    <script>${escapeInlineScript(appJs)}</script>
  </body>
</html>
`;

  fs.writeFileSync(outHtmlPath, html, "utf8");
  const sizeKb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
  console.log(`[standalone] 生成完了: ${outHtmlPath} (${sizeKb} KB)`);
}

buildStandalone().catch((err) => {
  console.error(err);
  process.exit(1);
});
