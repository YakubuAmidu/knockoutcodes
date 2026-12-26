import { createGlobalStyle } from "styled-components";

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
