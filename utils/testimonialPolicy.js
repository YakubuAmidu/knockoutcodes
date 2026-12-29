// Public testimonial image policy. No server-side image downloads.
const PHOTO_HOSTS = new Set(["images.unsplash.com", "plus.unsplash.com"]);
const UPLOAD = /^\/?uploads\/(?:testimonials|avatar)\/[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:png|jpe?g|webp|gif|avif)$/i;

export function testimonialImage(value) {
  if (typeof value !== "string") return "";
  const input = value.trim();
  if (!input || input.length > 500) return "";
  if (UPLOAD.test(input) && !input.includes("..")) {
    return "/" + input.replace(/^\/+/, "");
  }
  try {
    const url = new URL(input);
    if (url.origin === "https://knockoutcodes.onrender.com" &&
        !url.username && !url.password && !url.search && !url.hash &&
        UPLOAD.test(url.pathname) && !url.pathname.includes("..")) {
      return url.pathname;
    }
    if (
      url.protocol === "https:" &&
      PHOTO_HOSTS.has(url.hostname) &&
      !url.username && !url.password && !url.port &&
      url.pathname !== "/" && !url.hash
    ) return input;
  } catch {
    // Untrusted URL: display initials instead.
  }
  return "";
}

export function testimonialRating(value) {
  return typeof value === "number" && Number.isInteger(value) &&
    value >= 1 && value <= 5;
}

export const TESTIMONIAL_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const TESTIMONIAL_IMAGE_MIME_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);

export function testimonialUploadError(file) {
  if (!file) return "";
  if (!TESTIMONIAL_IMAGE_MIME_TYPES.includes(file.type)) return "Choose a JPG, PNG or WebP image.";
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > TESTIMONIAL_IMAGE_MAX_BYTES) {
    return "The image must be between 1 byte and 5 MB.";
  }
  return "";
}

// This path may only be generated for a real testimonial ID. It never accepts an external URL.
export function testimonialImagePath(id) {
  return typeof id === "string" && /^[a-f0-9]{24}$/i.test(id)
    ? `/api/v1/testimonials/${id}/image` : "";
}

export function testimonialDisplayImage(value, id) {
  const path = testimonialImagePath(id);
  return path && value === path ? path : testimonialImage(value);
}
