import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Automatically recover once if a stale hashed asset chunk fails to load after a deployment
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  try {
    const key = "gov_admin_chunk_reloaded";
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
