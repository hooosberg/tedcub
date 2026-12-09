import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AppPreferencesProvider, bootstrapAppPreferences } from "./preferences";
import { installOverlayScrollbars } from "./utils/overlay-scrollbars";
import "./styles.css";

bootstrapAppPreferences();
installOverlayScrollbars();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppPreferencesProvider>
      <App />
    </AppPreferencesProvider>
  </React.StrictMode>,
);
