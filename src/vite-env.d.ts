/// <reference types="vite/client" />

declare module "./scripts/dev-log-plugin.mjs" {
  import type { Plugin } from "vite";
  export function studioDevLogPlugin(): Plugin;
}
