// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

// One id per build: the scorer page saved for offline use always matches this build's files.
const buildId = Date.now().toString(36);

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [
      // Offline scoring: the scorer page and the app's files are kept on the phone so /app opens
      // without internet. Registration happens only in src/lib/sw-guard.ts (never in preview/dev).
      VitePWA({
        strategies: "generateSW",
        filename: "sw.js",
        injectRegister: null,
        registerType: "autoUpdate",
        manifest: false,
        devOptions: { enabled: false },
        // The Cloudflare build serves browser files from dist/client.
        outDir: "dist/client",
        workbox: {
          cacheId: "criclume",
          globDirectory: "dist/client",
          globPatterns: [
            "assets/**/*.{js,css,woff,woff2,png,jpg,svg,webp}",
            "offline.html",
            "icon-192.png",
            "icon-maskable-192.png",
            "favicon.png",
          ],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          importScripts: ["/sw-extras.js"],
          // Cache only isolated, cookie-free SSR shells, not actual user navigation responses.
          additionalManifestEntries: [
            { url: "/offline-shell/app", revision: buildId },
            { url: "/offline-shell/demo", revision: buildId },
          ],
          runtimeCaching: [
            {
              // App images (logo, icons) served by hosting under fixed per-file addresses: keep for offline.
              urlPattern: ({ request, url, sameOrigin }) =>
                sameOrigin &&
                request.destination === "image" &&
                url.pathname.startsWith("/__l5e/assets-v1/"),
              handler: "CacheFirst",
              options: {
                cacheName: "criclume-images",
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 3600 },
              },
            },
            {
              // Navigation must never persist account, match, auth or query-specific HTML.
              // On network failure, the imported worker helper chooses an isolated shell.
              urlPattern: ({ request, url, sameOrigin }) =>
                sameOrigin &&
                request.mode === "navigate" &&
                !url.pathname.startsWith("/~oauth") &&
                !url.pathname.startsWith("/api/") &&
                url.searchParams.get("sw") !== "off",
              handler: "NetworkOnly",
              options: {
                networkTimeoutSeconds: 6,
                plugins: [
                  {
                    handlerDidError: async ({ request }) => {
                      const worker = globalThis as unknown as {
                        criclumeOfflineFallback?: (request: Request) => Promise<Response>;
                      };
                      return worker.criclumeOfflineFallback
                        ? worker.criclumeOfflineFallback(request)
                        : Response.error();
                    },
                  },
                ],
              },
            },
          ],
        },
      }),
    ],
  },
});
