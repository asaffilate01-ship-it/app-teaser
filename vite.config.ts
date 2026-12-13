// Lovable's shared configuration owns TanStack Start, React, Tailwind and Nitro.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { generateSW } from "workbox-build";

// Generate once, after Nitro has assembled the actual deployable public directory.
// The earlier per-environment VitePWA hook targeted dist/client, which was empty.
function criclumePwa(): Plugin {
  return {
    name: "criclume-production-pwa",
    apply: "build",
    enforce: "post",
    buildApp: {
      order: "post",
      async handler(builder) {
        const publicDir = resolve(builder.config.root, ".output/public");
        for (const file of [
          "offline.html",
          "sw-extras.js",
          "icon-192.png",
          "icon-maskable-192.png",
          "favicon.png",
        ])
          await access(resolve(publicDir, file));

        const buildId = Date.now().toString(36);
        const result = await generateSW({
          cacheId: "criclume",
          globDirectory: publicDir,
          swDest: resolve(publicDir, "sw.js"),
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
          additionalManifestEntries: [
            { url: "/offline-shell/app", revision: buildId },
            { url: "/offline-shell/demo", revision: buildId },
          ],
          manifestTransforms: [
            async (entries) => {
              const urls = entries.map((entry) => entry.url);
              if (
                !urls.includes("offline.html") ||
                !urls.some((url) => /^assets\/.*\.js$/.test(url)) ||
                !urls.some((url) => /^assets\/.*\.css$/.test(url))
              )
                throw new Error("Production offline inventory is missing HTML or browser assets.");
              return { manifest: entries, warnings: [] };
            },
          ],
          runtimeCaching: [
            {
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
              // Never cache navigation responses containing match or account context.
              urlPattern: ({ request, url, sameOrigin }) =>
                sameOrigin &&
                request.mode === "navigate" &&
                !url.pathname.startsWith("/~oauth") &&
                !url.pathname.startsWith("/api/") &&
                url.searchParams.get("sw") !== "off",
              handler: "NetworkOnly",
              options: {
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
        });
        if (result.warnings.length > 0 || result.count < 8)
          throw new Error("Incomplete production PWA precache: " + result.warnings.join("; "));
        console.log("CricLume production PWA precached " + result.count + " entries.");
      },
    },
  };
}

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  vite: { plugins: [criclumePwa()] },
});
