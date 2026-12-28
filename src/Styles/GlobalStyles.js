import { createGlobalStyle } from "styled-components";

export const AppearanceTokens = createGlobalStyle`
  :root {
    /* Adaptive surface tokens for legacy member and admin pages. */
    --kc-page: ${({ theme }) => theme.mode === "light" ? "radial-gradient(ellipse at 10% 0%, #fff9f2 0%, #f5ede4 50%, #e8d4c0 100%)" : "radial-gradient(ellipse at 10% 0%, #5a3825 0%, #2f1b12 42%, #1c100b 100%)"};
    --kc-panel: ${({ theme }) => theme.mode === "light" ? "#fff9f2" : "#382319"};
    --kc-panel-gradient: ${({ theme }) => theme.mode === "light" ? "linear-gradient(145deg,#ffffff,#f5e8db)" : "linear-gradient(145deg,#482d20,#2b1a13)"};
    --kc-inset: ${({ theme }) => theme.mode === "light" ? "#f1e2d4" : "#291a12"};
    --kc-hover: ${({ theme }) => theme.mode === "light" ? "#e6d3c0" : "#4b3021"};
    --kc-active: ${({ theme }) => theme.mode === "light" ? "#e4ccb5" : "#513523"};
    --kc-text: ${({ theme }) => theme.mode === "light" ? "#2f1b12" : "#fff9f2"};
    --kc-muted: ${({ theme }) => theme.mode === "light" ? "#654b3b" : "#d0b7a4"};
    --kc-accent: ${({ theme }) => theme.mode === "light" ? "#80502e" : "#e5c5a6"};
    --kc-line: ${({ theme }) => theme.mode === "light" ? "#5a38252b" : "#d6b69f38"};
    --kc-track: ${({ theme }) => theme.mode === "light" ? "#8b5b382d" : "#d6b69f25"};
    --kc-progress: ${({ theme }) => theme.mode === "light" ? "linear-gradient(90deg,#845132,#b9875b)" : "linear-gradient(90deg,#b9875b,#f0d2b7)"};
    --kc-title: ${({ theme }) => theme.mode === "light" ? "linear-gradient(120deg,#2f1b12,#85542f)" : "linear-gradient(120deg,#fff9f2,#d6b69f)"};
    --kc-danger: ${({ theme }) => theme.mode === "light" ? "#962d29" : "#ffb4b4"};
    --kc-positive: ${({ theme }) => theme.mode === "light" ? "#1c643b" : "#9be7bb"};
    --kc-info: ${({ theme }) => theme.mode === "light" ? "#275e84" : "#b8ddf6"};
    --kc-warning: ${({ theme }) => theme.mode === "light" ? "#85520f" : "#ffd97a"};
    --kc-shadow: ${({ theme }) => theme.mode === "light" ? "0 12px 32px #5a38251a" : "0 16px 38px #0004"};
  }
`;

const GlobalStyles = createGlobalStyle`
  :root {
    color-scheme: ${({ theme }) => (theme.mode === "light" ? "light" : "dark")};
  }

  * {
    box-sizing: border-box;
  }

  html,
  body,
  #root {
    height: 100%;
  }

  body {
    margin: 0;

    font-family:
      ui-sans-serif,
      system-ui,
      -apple-system,
      "Inter",
      "Segoe UI",
      Roboto,
      Arial,
      "Apple Color Emoji",
      "Segoe UI Emoji";

    background: ${({ theme }) =>
      theme.gradients?.canvas || theme.colors.darkBrown};

    color: ${({ theme }) => theme.colors.onCanvas || theme.colors.white};

    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  img {
    max-width: 100%;
    display: block;
  }

  button {
    font: inherit;
    cursor: pointer;
    border: 0;
    background: transparent;
  }

  button:disabled {
    cursor: not-allowed;
  }

  :focus-visible {
    outline: 2px solid ${({ theme }) =>
      theme.colors.focus || theme.colors.lightBrown};

    outline-offset: 4px;
  }

  ::selection {
    background: ${({ theme }) => theme.colors.lightBrown};
    color: ${({ theme }) => theme.colors.espresso};
  }

  .container {
    width: min(
      ${({ theme }) => theme.layout.max},
      ${({ theme }) => theme.layout.gutter}
    );

    margin: 0 auto;
    padding: 0 1rem;
  }

  @media (hover: hover) {
    .hover-raise {
      transition:
        transform 0.25s ease,
        box-shadow 0.35s ease;
    }

    .hover-raise:hover {
      transform: translateY(-3px);
      box-shadow: ${({ theme }) => theme.shadow.premium};
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hover-raise {
      transition: none;
    }

    .hover-raise:hover {
      transform: none;
    }
  }
`;

export default GlobalStyles;
