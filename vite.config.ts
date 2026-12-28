import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// One config, two builds: `vite build` for the browser and `vite build --ssr` for the server.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: isSsrBuild ? [] : [react(), tailwindcss()],
  publicDir: isSsrBuild ? false : "public",
  build: isSsrBuild
    ? { outDir: "dist/server", target: "node22", rollupOptions: { output: { entryFileNames: "index.js" } } }
    : { outDir: "dist/client", target: "es2022", assetsInlineLimit: 0 },
  server: { host: true, proxy: { "/api": { target: "http://localhost:3000", ws: true } } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      { extends: true, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], testTimeout: 60_000 } },
    ],
  },
}));
