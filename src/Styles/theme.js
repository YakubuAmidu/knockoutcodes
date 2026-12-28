const colors = {
  // Original brand colors
  darkBrown: "#2F1B12",
  brown: "#5A3825",
  lightBrown: "#D6B69F",
  black: "#000000",
  white: "#FFFFFF",
  ivory: "#FFF9F2",
  cocoa: "#3D261A",
  glass: "rgba(255,255,255,0.06)",

  // Premium brand colors
  espresso: "#1C100B",
  walnut: "#4A2D20",
  bronze: "#B9875B",
  champagne: "#EAD0B5",
  caramel: "#C49A76",
  cream: "#F4E7DA",
  mutedBrown: "#A98B76",

  // Status colors
  success: "#4CAF82",
  warning: "#E2B76B",
  danger: "#E57373",
  info: "#82AED8",
};

const sharedTheme = {
  radius: {
    sm: "10px",
    md: "16px",
    lg: "22px",
    xl: "28px",
    pill: "999px",
  },

  shadow: {
    soft: "0 10px 30px rgba(0,0,0,0.18)",
    hard: "0 18px 44px rgba(0,0,0,0.28)",
    glow: "0 0 0 1px rgba(255,255,255,0.08), 0 16px 40px rgba(45,18,8,0.35)",

    premium: `
      0 24px 60px rgba(0,0,0,0.30),
      inset 0 1px 0 rgba(255,255,255,0.08)
    `,

    bronze: `
      0 12px 30px rgba(185,135,91,0.20)
    `,

    inset: `
      inset 0 1px 0 rgba(255,255,255,0.12),
      inset 0 -1px 0 rgba(0,0,0,0.16)
    `,
  },

  layout: {
    max: "1200px",
    gutter: "92vw",
  },

  transition: {
    fast: "150ms ease",
    normal: "250ms ease",
    smooth: "350ms cubic-bezier(0.22, 1, 0.36, 1)",
  },
};

const gradients = {
  canvas: `
    radial-gradient(
      ellipse at top,
      #3D261A 0%,
      #2F1B12 48%,
      #24140D 100%
    )
  `,

  topBar: `
    linear-gradient(
      135deg,
      #3D261A 0%,
      #2F1B12 55%,
      #24140D 100%
    )
  `,

  bronze: `
    linear-gradient(
      135deg,
      #EAD0B5 0%,
      #D6B69F 45%,
      #B9875B 100%
    )
  `,

  darkSurface: `
    linear-gradient(
      145deg,
      #4A2D20 0%,
      #3D261A 55%,
      #2F1B12 100%
    )
  `,

  lightSurface: `
    linear-gradient(
      145deg,
      #FFFFFF 0%,
      #FFF9F2 55%,
      #F4E7DA 100%
    )
  `,
};

export const darkTheme = {
  ...sharedTheme,

  mode: "dark",

  colors: {
    ...colors,

    canvas: colors.darkBrown,
    surface: colors.cocoa,
    surfaceAlt: colors.walnut,
    surfaceElevated: colors.brown,

    textPrimary: colors.white,
    textSecondary: colors.lightBrown,
    textMuted: "#C4A895",

    onCanvas: colors.white,
    accent: colors.champagne,
    onAccent: colors.espresso,

    border: "rgba(214,182,159,0.12)",
    focus: colors.champagne,
    surfaceGlass: "rgba(255,255,255,0.05)",
  },

  gradients: {
    ...gradients,
    surface: gradients.darkSurface,
  },
};

export const lightTheme = {
  ...sharedTheme,

  mode: "light",

  colors: {
    ...colors,

    canvas: "#F5EDE4",
    surface: colors.ivory,
    surfaceAlt: colors.cream,
    surfaceElevated: colors.white,

    textPrimary: colors.darkBrown,
    textSecondary: colors.brown,
    textMuted: "#765F50",

    onCanvas: colors.darkBrown,
    accent: "#85542F",
    onAccent: colors.espresso,

    border: "rgba(90,56,37,0.12)",
    focus: colors.bronze,
    surfaceGlass: "rgba(90,56,37,0.04)",
  },

  gradients: {
    ...gradients,
    canvas: "radial-gradient(ellipse at top, #FFF9F2 0%, #F5EDE4 55%, #EBD9C8 100%)",
    surface: gradients.lightSurface,
  },
};

// Preserve compatibility with existing default imports.
const theme = darkTheme;

export default theme;
