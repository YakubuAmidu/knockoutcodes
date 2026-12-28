import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";

import { ThemeProvider } from "styled-components";
import { darkTheme, lightTheme } from "../Styles/theme.js";
import { AppearanceTokens } from "../Styles/GlobalStyles.js";

const ThemeModeContext = createContext(null);

const STORAGE_KEY = "knockoutcodes-theme-mode";

function getInitialMode() {
  try {
    if (typeof window === "undefined") {
      return "dark";
    }

    const savedMode = window.localStorage.getItem(STORAGE_KEY);

    return savedMode === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function ThemeModeProvider({ children }) {
  const [mode, setModeState] = useState(getInitialMode);

  const isDark = mode === "dark";

  const activeTheme = isDark ? darkTheme : lightTheme;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Theme switching remains functional if storage is unavailable.
    }
  }, [mode]);

  const toggleMode = useCallback(() => {
    setModeState((previousMode) =>
      previousMode === "dark" ? "light" : "dark",
    );
  }, []);

  const setMode = useCallback((nextMode) => {
    if (nextMode === "light" || nextMode === "dark") {
      setModeState(nextMode);
    }
  }, []);

  const value = useMemo(
    () => ({
      mode,
      isDark,
      toggleMode,
      setMode,
    }),
    [mode, isDark, toggleMode, setMode],
  );

  return (
    <ThemeModeContext.Provider value={value}>
      <ThemeProvider theme={activeTheme}>
        <AppearanceTokens />
        {children}
      </ThemeProvider>
    </ThemeModeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useThemeMode() {
  const context = useContext(ThemeModeContext);

  if (!context) {
    throw new Error("useThemeMode must be used inside ThemeModeProvider.");
  }

  return context;
}
