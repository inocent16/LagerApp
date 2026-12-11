import { defineConfig } from "vitest/config";
import solid from "@solidjs/vite-plugin";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    solid({ diagnostics: true }),
    VitePWA({
      registerType: "autoUpdate",
      // Keep registration in an external script so a strict CSP needs no
      // unsafe-inline exception for scripts.
      injectRegister: "script-defer",
      includeAssets: ["favicon.svg"],
      manifest: {
        id: "/",
        name: "LagerApp",
        short_name: "LagerApp",
        description: "Mobile Bestands- und Chargenverwaltung",
        lang: "de",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#f8fafc",
        background_color: "#f8fafc",
        icons: [
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
          { src: "/icons/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" }
        ]
      },
      workbox: {
        // Precache static app assets only; never cache API responses or auth data.
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
        navigateFallback: "/index.html"
      }
    })
  ],
  server: { host: "0.0.0.0", port: 3000, strictPort: true },
  test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
  build: { target: "esnext", assetsInlineLimit: 0 }
});
