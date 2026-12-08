import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react-swc";
import { defineConfig, loadEnv } from "vite";
import { studioDevLogPlugin } from "./scripts/dev-log-plugin.mjs";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const mivoOrigin = env.VITE_MIVO_ORIGIN || "https://aigc.xindong.com";
  const mivoProxy = {
    "/mivo-proxy": {
      target: mivoOrigin,
      changeOrigin: true,
      secure: true,
      rewrite: (path: string) => path.replace(/^\/mivo-proxy/, ""),
    },
  };

  return {
    plugins: [react(), tailwindcss(), studioDevLogPlugin()],
    resolve: {
      alias: {
        "@": new URL("./src", import.meta.url).pathname,
      },
    },
    server: {
      port: 4310,
      strictPort: false,
      proxy: mivoProxy,
    },
    preview: {
      port: 4310,
      strictPort: false,
      proxy: mivoProxy,
    },
  };
});
