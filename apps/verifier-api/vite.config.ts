import { defineConfig } from "vite";

// 核實端以 Vite SSR build 產出可直接由 Node 執行的 dist/server.js。
export default defineConfig({
  build: {
    ssr: "src/server.ts",
    outDir: "dist",
    target: "node24",
    emptyOutDir: true,
  },
  ssr: {
    noExternal: ["@dezeta/protocol", "@dezeta/ledger-core"],
  },
});
