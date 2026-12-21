import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import path from "node:path";
import { Agent } from "node:https";
import tls from "node:tls";

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Serve local API requests on the Vite origin, including custom dev ports.
  const target = env.VITE_API_BASE_URL;
  const localApi = command === "serve" && !isPreview && mode === "development" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(target);
  const publicApi = localApi ? "" : target;
  return {
    plugins: [
      react(),
      svgr(),
      {
        name: "showroom-api-origin",
        configureServer(server) {
          server.middlewares.use("/showroom/config.json", (_, res) => {
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ api: publicApi }));
          });
        },
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "showroom/config.json",
            source: JSON.stringify({ api: env.VITE_API_BASE_URL }),
          });
        },
      },
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    server: {
      port: 5173,
      host: localApi ? "localhost" : true,
      proxy: localApi ? {
        "^/(?:api|hubs|uploads|image|video|document|other|images/market(?!/express[.]webp|/.*[?]fallback))(/|$)": {
          target,
          changeOrigin: true,
          ws: true,
          // Trust the installed .NET development certificate, keeping TLS verification on.
          agent: target.startsWith("https:") && tls.getCACertificates
            ? new Agent({ ca: tls.getCACertificates("system") })
            : undefined,
        },
      } : undefined,
    },
    preview: {
      port: 4173,
      host: true,
    },
    define: {
      ...(localApi ? { "import.meta.env.VITE_API_BASE_URL": JSON.stringify(publicApi) } : {}),
      __APP_VERSION__: JSON.stringify(env.npm_package_version ?? "0.1.0"),
    },
  };
});
