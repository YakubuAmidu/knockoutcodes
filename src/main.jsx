// src/main.jsx

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";

import App from "./App.jsx";
import GlobalStyles from "./Styles/GlobalStyles.js";
import MaintenanceGate from "./components/MaintenanceGate.jsx";

import { ThemeModeProvider } from "./context/ThemeModeContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import { store } from "./store/store.js";

import { I18nProvider } from "./i18n";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Provider store={store}>
      <ThemeModeProvider>
        <GlobalStyles />

        <BrowserRouter>
          <AuthProvider>
            <ToastProvider placement="top-right" max={6} defaultDuration={4500}>
              <I18nProvider>
                <MaintenanceGate>
                  <App />
                </MaintenanceGate>
              </I18nProvider>
            </ToastProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeModeProvider>
    </Provider>
  </React.StrictMode>,
);
