import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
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
