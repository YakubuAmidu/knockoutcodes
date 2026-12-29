import multer from "multer";
import { TESTIMONIAL_IMAGE_MAX_BYTES, TESTIMONIAL_IMAGE_MIME_TYPES } from "../utils/testimonialPolicy.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: TESTIMONIAL_IMAGE_MAX_BYTES, files: 1,
    fields: 6, fieldSize: 5000, fieldNameSize: 50, parts: 8,
  },
  fileFilter(_req, file, cb) {
    if (!TESTIMONIAL_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error("Unsupported image type."));
    }
    return cb(null, true);
  },
}).single("image");

export function testimonialImageUpload(req, res, next) {
  // Keep existing JSON clients compatible when they are not uploading a file.
  if (!req.is("multipart/form-data")) return next();
  upload(req, res, (error) => {
    if (!error) return next();
    const tooLarge = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE";
    return res.status(tooLarge ? 413 : 400).json({
      success: false,
      message: tooLarge ? "Image cannot exceed 5 MB." : "Invalid upload. Choose one JPG, PNG or WebP image.",
    });
  });
}
