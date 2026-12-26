// models/EbookAssetModel.js

import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const MAX_IMAGE_DIMENSION = 6000;
const MAX_IMAGE_PIXELS = 24000000;

const ASSET_TYPES = ["front_cover", "back_cover", "page_image"];

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

/* =========================================================
   IMAGE SIGNATURE VALIDATION
========================================================= */

function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return null;
  }

  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return "image/png";
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

/* =========================================================
   EBOOK ASSET SCHEMA
========================================================= */

const ebookAssetSchema = new mongoose.Schema(
  {
    /* =========================
       Book relationship
    ========================= */

    ebook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ebook",
      required: [true, "EBook reference is required."],

      immutable: true,
    },

    kind: {
      type: String,
      enum: ASSET_TYPES,
      required: [true, "Asset type is required."],

      immutable: true,
    },

    label: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },

    /* =========================
       Image metadata
    ========================= */

    mimeType: {
      type: String,
      enum: ALLOWED_MIME_TYPES,
      required: [true, "Image MIME type is required."],

      immutable: true,
    },

    width: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_IMAGE_DIMENSION,

      immutable: true,

      validate: {
        validator: Number.isSafeInteger,
        message: "Image width must be an integer.",
      },
    },

    height: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_IMAGE_DIMENSION,

      immutable: true,

      validate: {
        validator: Number.isSafeInteger,
        message: "Image height must be an integer.",
      },
    },

    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_IMAGE_SIZE,

      immutable: true,

      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid image size.",
      },
    },

    /* =========================
       Duplicate image protection
    ========================= */

    sha256: {
      type: String,
      required: true,
      lowercase: true,

      match: /^[a-f0-9]{64}$/,

      immutable: true,
      select: false,
    },

    /* =========================
       Private binary storage
    ========================= */

    data: {
      type: Buffer,
      required: [true, "Image data is required."],

      select: false,
      immutable: true,
    },

    /* =========================
       Admin accountability
    ========================= */

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Asset creator is required."],

      immutable: true,
    },
  },

  {
    timestamps: true,

    strict: "throw",

    optimisticConcurrency: true,

    toJSON: {
      transform(_document, result) {
        delete result.data;
        delete result.sha256;

        return result;
      },
    },
  },
);

/* =========================================================
   IMAGE SECURITY VALIDATION
========================================================= */

ebookAssetSchema.pre("validate", function () {
  if (Number(this.width) * Number(this.height) > MAX_IMAGE_PIXELS) {
    this.invalidate("width", "Image resolution exceeds the permitted limit.");
  }

  if (!this.isNew && !this.isModified("data")) {
    return;
  }

  const buffer = this.data;

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    this.invalidate("data", "Invalid image data.");

    return;
  }

  if (buffer.length > MAX_IMAGE_SIZE) {
    this.invalidate("data", "Image exceeds the maximum 5 MB size.");

    return;
  }

  const detectedMimeType = detectImageType(buffer);

  if (!detectedMimeType || detectedMimeType !== this.mimeType) {
    this.invalidate(
      "mimeType",
      "Image signature does not match its MIME type.",
    );

    return;
  }

  // Calculate trusted metadata on the server.

  this.sizeBytes = buffer.length;

  this.sha256 = createHash("sha256").update(buffer).digest("hex");
});

/* =========================================================
   DATABASE INDEXES
========================================================= */

ebookAssetSchema.index({
  ebook: 1,
  createdAt: -1,
});

ebookAssetSchema.index({
  ebook: 1,
  kind: 1,
});

ebookAssetSchema.index(
  {
    ebook: 1,
    kind: 1,
    sha256: 1,
  },

  {
    unique: true,
    name: "unique_ebook_asset",
  },
);

/* =========================================================
   MODEL EXPORT
========================================================= */

const EbookAsset =
  mongoose.models.EbookAsset || mongoose.model("EbookAsset", ebookAssetSchema);

export default EbookAsset;
