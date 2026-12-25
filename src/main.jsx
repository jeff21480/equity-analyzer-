import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import "./light.css";
import "./light-extra.css";
import { installErrorHooks } from "./lib/errlog.js";
import { installPreviewFetch } from "./lib/previewFree.js";

installPreviewFetch(); // 👁 administrator's "as an ordinary user" view

installErrorHooks();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
