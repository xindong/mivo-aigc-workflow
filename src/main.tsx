import { installGlobalErrorLogging } from "@/lib/studio-logger";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

installGlobalErrorLogging();

// Freeze CSS animations while this window is hidden or unfocused (see index.css).
const syncIdle = () => {
  const idle = document.hidden || !document.hasFocus();
  document.documentElement.toggleAttribute("data-idle", idle);
};
window.addEventListener("focus", syncIdle);
window.addEventListener("blur", syncIdle);
document.addEventListener("visibilitychange", syncIdle);
syncIdle();

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root element not found");
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
