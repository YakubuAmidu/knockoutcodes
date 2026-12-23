// src/utils/csrf.js
import axios from "axios";
import { apiBase, useSiteProxy } from "./apiBase";

const CSRF_STORAGE_KEY = "kc_csrf_token";

let csrfTokenMemory = "";
let csrfPromise = null;

function getCookie(name) {
  try {
    if (typeof document === "undefined") return "";

    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = document.cookie.match(
      new RegExp(`(?:^|; )${escaped}=([^;]*)`),
    );

    return match ? decodeURIComponent(match[1]) : "";
  } catch {
    return "";
  }
}

function getStoredToken() {
  try {
    if (typeof window === "undefined") return "";
    return window.sessionStorage.getItem(CSRF_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function setStoredToken(token) {
  try {
    if (typeof window === "undefined" || !token) return;
    window.sessionStorage.setItem(CSRF_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export async function getCsrfToken({ force = false } = {}) {
  const cookieToken = getCookie("csrfToken");
  const storedToken = getStoredToken();

  if (!force && cookieToken) {
    csrfTokenMemory = cookieToken;
    setStoredToken(cookieToken);
    return cookieToken;
  }

  if (!force && !useSiteProxy && csrfTokenMemory) {
    return csrfTokenMemory;
  }

  if (!force && !useSiteProxy && storedToken) {
    csrfTokenMemory = storedToken;
    return storedToken;
  }

  if (!csrfPromise) {
    csrfPromise = axios
      .get(`${apiBase}/auth/csrf`, {
        withCredentials: true,
        timeout: 10000,
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      })
      .then((res) => {
        const token =
          res?.data?.csrfToken ||
          res?.data?.token ||
          res?.data?.data?.csrfToken ||
          res?.data?.data?.token ||
          getCookie("csrfToken") ||
          "";

        if (useSiteProxy && (!token || getCookie("csrfToken") !== token)) {
          clearCsrfToken();
          throw new Error("Could not set the sign-in cookie. Reload this page and try again.");
        }
        csrfTokenMemory = token;
        setStoredToken(token);

        return token;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }

  return csrfPromise;
}

export function clearCsrfToken() {
  csrfTokenMemory = "";

  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export default getCsrfToken;
