import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const webDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(webDir, "dist");
const docsDir = path.resolve(webDir, "..", "docs");

function syncDocsPlugin(): Plugin {
  return {
    name: "sync-docs",
    apply: "build",
    closeBundle() {
      fs.rmSync(docsDir, { recursive: true, force: true });
      fs.cpSync(distDir, docsDir, { recursive: true });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [syncDocsPlugin()],
  server: {
    port: 5173,
    open: false,
  },
  worker: {
    format: "es",
  },
  build: {
    outDir: "dist",
    target: "es2022",
  },
});
