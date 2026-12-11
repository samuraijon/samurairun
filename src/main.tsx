import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/paper.css";
import "./styles/census.css";
import "./styles/census-images.css";
import "../styles/tokens.css";
import "../styles/paper3.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
