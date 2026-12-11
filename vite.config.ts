import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { fileRoutes } from "filesystem-routing/vite";
import solid from "@solidjs/vite-plugin";

export default defineConfig({
  resolve: {
    alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  plugins: [
    solid({ start: true, extensions: [".jsx", ".tsx"], diagnostics: true, ssr: true }),
    fileRoutes({ types: true }),
  ],
  server: { port: 3000 },
  build: { target: "esnext", assetsInlineLimit: 0 },
  test: { environment: "node", globals: false },
});