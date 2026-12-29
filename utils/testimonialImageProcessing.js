import sharp from "sharp";
import { TESTIMONIAL_IMAGE_MAX_BYTES } from "./testimonialPolicy.js";

const formats = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" };
export const MAX_STORED_TESTIMONIAL_IMAGE = 350 * 1024;
const MAX_PIXELS = 25000000;
const MAX_DIMENSION = 10000;

function invalid(message = "The image could not be verified. Choose a valid JPG, PNG or WebP image.") {
  return Object.assign(new Error(message), { testimonialImageError: true });
}

function signature(buffer, format) {
  if (format === "jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (format === "png") return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (format === "webp") return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  return false;
}

export async function normalizeTestimonialImage(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0 ||
      file.buffer.length > TESTIMONIAL_IMAGE_MAX_BYTES) throw invalid("Image cannot exceed 5 MB.");
  const expected = formats[file.mimetype];
  if (!expected || !signature(file.buffer, expected)) throw invalid();
  try {
    const pipeline = sharp(file.buffer, {
      failOn: "warning", limitInputPixels: MAX_PIXELS,
      limitInputChannels: 5, sequentialRead: true, animated: false, unlimited: false,
    });
    const meta = await pipeline.metadata();
    if (meta.format !== expected || !meta.width || !meta.height ||
        meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION ||
        meta.width * meta.height > MAX_PIXELS || Number(meta.pages || 1) > 1) {
      throw invalid("Choose a still image with supported dimensions.");
    }
    // Decode and re-encode, strip metadata and never keep the supplied filename or raw bytes.
    const data = await pipeline.autoOrient().resize({
      width: 700, height: 700, fit: "inside", withoutEnlargement: true,
    }).flatten({ background: "#fff9f2" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    if (!data.length || data.length > MAX_STORED_TESTIMONIAL_IMAGE) throw invalid("The optimized image is too large. Choose a smaller image.");
    return data;
  } catch (error) {
    if (error?.testimonialImageError) throw error;
    throw invalid();
  }
}
