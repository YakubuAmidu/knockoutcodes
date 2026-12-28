// Only the production Netlify site has the same-origin API rewrite.
// Keep configured addresses for local development and direct media links.
const configuredBase =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  "https://knockoutcodes.onrender.com/api/v1";

export const useSiteProxy =
  import.meta.env.PROD &&
  typeof window !== "undefined" &&
  ["https://knockoutcodes.netlify.app", "https://silver-pasca-64a87c.netlify.app"].includes(window.location.origin);

export const apiBase = useSiteProxy ? "/api/v1" : configuredBase;
export const mediaOrigin = configuredBase.replace(/\/api\/v1\/?$/, "");
