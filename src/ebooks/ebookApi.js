import axios from "../../utils/axiosInstance.js";

const base = "/ebooks";
export const objectId = (value) => /^[a-f\d]{24}$/i.test(String(value || ""));
export const bookId = (book) => String(book?._id || "");
export const readerPath = (book) => "/ebooks/read/" + encodeURIComponent(bookId(book));
export const detailPath = (book) => "/ebooks/" + encodeURIComponent(book?.slug || "");
export const money = (cents, currency = "USD") =>
  Number.isSafeInteger(Number(cents)) && Number(cents) >= 0
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: currency === "USD" ? currency : "USD" }).format(Number(cents) / 100)
    : "Price unavailable";

export const errorMessage = (error) =>
  error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";

export function queryPath(path, params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  return base + path + (query.size ? "?" + query.toString() : "");
}

export const api = {
  get: async (path, params, signal) => (await axios.get(queryPath(path, params), { signal })).data,
  post: async (path, body) => (await axios.post(base + path, body)).data,
  patch: async (path, body) => (await axios.patch(base + path, body)).data,
  remove: async (path) => (await axios.delete(base + path)).data,
  asset: async (id, signal) => {
    if (!objectId(id)) throw new Error("Invalid image reference.");
    const response = await axios.get(base + "/assets/" + id, { responseType: "blob", signal });
    if (!/^image\/(jpeg|png|webp)$/i.test(response.data?.type || "")) throw new Error("Image unavailable.");
    return response.data;
  },
  upload: async (id, file, kind, label = "") => {
    if (!objectId(id) || !file || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      throw new Error("Choose a JPG, PNG or WebP image up to 5 MB.");
    }
    const form = new FormData();
    form.append("kind", kind);
    form.append("label", label);
    form.append("image", file);
    return (await axios.post(base + "/admin/" + id + "/assets", form)).data;
  },
};

export function assetId(value) {
  const text = String(value || "");
  if (objectId(text)) return text;
  return text.match(/^\/api\/v1\/ebooks\/assets\/([a-f\d]{24})$/i)?.[1] || "";
}

export const levelText = (level) => ({ all: "All levels", beginner: "Beginner", intermediate: "Intermediate", advance: "Advanced", complete: "Complete system" })[level] || "All levels";

// Public feature flag only — the server independently authorizes checkout.
export const CHECKOUT_ENABLED = import.meta.env.VITE_EBOOK_CHECKOUT_ENABLED === "true";

export async function startEbookCheckout(ebookId) {
  if (!CHECKOUT_ENABLED) throw new Error("Online purchasing is temporarily unavailable.");
  if (!objectId(ebookId)) throw new Error("Invalid eBook ID.");
  // Never send a client-controlled price, currency, user ID or redirect URL.
  const { data } = await axios.post("/checkout/ebooks", { ebookId }, { timeout: 45000 });
  if (data?.success !== true || data.ebookId !== ebookId.toLowerCase()) {
    throw new Error("Unable to verify the checkout response. Please try again.");
  }
  if (data.alreadyOwned === true && !data.pendingFulfillment && !data.url) {
    return { status: "owned" };
  }
  if (data.pendingFulfillment === true && !data.alreadyOwned && !data.url) {
    return { status: "pending" };
  }
  if (data.alreadyOwned || data.pendingFulfillment || typeof data.url !== "string") {
    throw new Error("Invalid checkout response. Please try again.");
  }
  let url;
  try { url = new URL(data.url); } catch { throw new Error("Invalid payment link."); }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "checkout.stripe.com" ||
    url.port || url.username || url.password
  ) {
    throw new Error("The payment link could not be verified.");
  }
  return { status: "redirect", url: url.href };
}
