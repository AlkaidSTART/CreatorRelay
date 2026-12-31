import { BrowserWorkspace } from "./features/creator-center/BrowserWorkspace";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./routes/router";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
    <BrowserWorkspace />
  </React.StrictMode>,
);
