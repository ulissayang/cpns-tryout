import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const buildId = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export default defineConfig({
  plugins: [
    react(),
    {
      name: "emit-version-json",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: buildId }) });
      },
    },
  ],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
});
