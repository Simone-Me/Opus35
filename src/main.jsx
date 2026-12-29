import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";
import { detectLanguage, setLanguage } from "./lib/i18n";

function renderApp() {
  createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
  );
}

// If a language file cannot be loaded, the app still opens in English.
setLanguage(detectLanguage())
  .catch((loadError) => console.warn("Language unavailable", loadError))
  .then(renderApp);
