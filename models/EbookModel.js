// models/EbookModel.js

import mongoose from "mongoose";

/* =========================================================
   CONSTANTS
========================================================= */

const EBOOK_STATUSES = ["draft", "published", "archived"];

const EBOOK_LEVELS = ["all", "beginner", "intermediate", "advance", "complete"];

function normalizeLevel(value) {
  const level = String(value || "")
    .trim()
    .toLowerCase();

  return level === "advanced" ? "advance" : level;
}

/* =========================================================
   EBOOK SCHEMA
========================================================= */

const ebookSchema = new mongoose.Schema(
  {
    /* =========================
       Book identity
    ========================= */

    title: {
      type: String,
      required: [true, "Book title is required."],
      trim: true,
      maxlength: 180,
    },

    slug: {
      type: String,
      required: [true, "Book slug is required."],
      trim: true,
      lowercase: true,
      maxlength: 180,

      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid book slug."],
    },

    subtitle: {
      type: String,
      trim: true,
      maxlength: 250,
      default: "",
    },

    author: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "KnockoutCodes",
    },

    summary: {
      type: String,
      trim: true,
      maxlength: 350,
      default: "",
    },

    description: {
      type: String,
      trim: true,
      maxlength: 12000,
      default: "",
    },

    /* =========================
       Classification
    ========================= */

    category: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "Boxing",
    },

    level: {
      type: String,
      enum: EBOOK_LEVELS,
      set: normalizeLevel,
      default: "all",
    },

    language: {
      type: String,
      trim: true,
      maxlength: 40,
      default: "English",
    },

    tags: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 50,
        },
      ],

      default: [],

      validate: {
        validator(values) {
          return Array.isArray(values) && values.length <= 15;
        },

        message: "A book cannot have more than 15 tags.",
      },
    },

    highlights: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 200,
        },
      ],

      default: [],

      validate: {
        validator(values) {
          return Array.isArray(values) && values.length <= 12;
        },

        message: "A book cannot have more than 12 highlights.",
      },
    },

    /* =========================
       Front and back covers
    ========================= */

    coverImage: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: "",
    },

    backCoverImage: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: "",
    },

    /* =========================
       Pricing

       Store money as integer cents.
       Example: $39.00 = 3900
    ========================= */

    priceInCents: {
      type: Number,
      default: 0,
      min: [0, "Book price cannot be negative."],

      validate: {
        validator: Number.isSafeInteger,
        message: "Book price must use integer cents.",
      },
    },

    currency: {
      type: String,
      enum: ["USD"],
      trim: true,
      uppercase: true,
      default: "USD",
    },

    /* =========================
       Page metadata

       Actual book pages are stored
       in a separate protected model.
    ========================= */

    pageCount: {
      type: Number,
      default: 0,
      min: 0,

      validate: {
        validator: Number.isSafeInteger,
        message: "Page count must be an integer.",
      },
    },

    previewPageCount: {
      type: Number,
      enum: [2, 3],
      default: 3,
    },

    /* =========================
       Publishing
    ========================= */

    status: {
      type: String,
      enum: EBOOK_STATUSES,
      default: "draft",
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    publishedAt: {
      type: Date,
      default: null,
    },

    archivedAt: {
      type: Date,
      default: null,
    },

    /* =========================
       Admin accountability
    ========================= */

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Book creator is required."],
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },

  {
    timestamps: true,

    strict: "throw",

    optimisticConcurrency: true,
  },
);

/* =========================================================
   PUBLISHING VALIDATION
========================================================= */

ebookSchema.pre("validate", function () {
  if (this.status !== "published") {
    return;
  }

  if (!this.author) {
    this.invalidate("author", "Published eBooks must have an author.");
  }

  if (!this.description) {
    this.invalidate("description", "Published eBooks require a description.");
  }

  if (!this.coverImage) {
    this.invalidate("coverImage", "Published eBooks require a front cover.");
  }

  if (!this.backCoverImage) {
    this.invalidate("backCoverImage", "Published eBooks require a back cover.");
  }

  if (!Number.isSafeInteger(this.priceInCents) || this.priceInCents < 50) {
    this.invalidate(
      "priceInCents",
      "Published eBooks must cost at least $0.50.",
    );
  }

  if (this.pageCount <= this.previewPageCount) {
    this.invalidate(
      "pageCount",
      "The book must contain more pages than its free preview.",
    );
  }
});

/* =========================================================
   DATABASE INDEXES
========================================================= */

ebookSchema.index(
  { slug: 1 },
  {
    unique: true,
    name: "unique_ebook_slug",
  },
);

ebookSchema.index({
  status: 1,
  publishedAt: -1,
});

ebookSchema.index({
  status: 1,
  isFeatured: -1,
  publishedAt: -1,
});

ebookSchema.index({
  status: 1,
  category: 1,
  level: 1,
});

ebookSchema.index({
  createdBy: 1,
  createdAt: -1,
});

ebookSchema.index(
  {
    title: "text",
    author: "text",
    description: "text",
    tags: "text",
  },
  {
    name: "ebook_search_index",

    weights: {
      title: 10,
      author: 5,
      tags: 4,
      description: 1,
    },
  },
);

/* =========================================================
   MODEL EXPORT
========================================================= */

const Ebook = mongoose.models.Ebook || mongoose.model("Ebook", ebookSchema);

export default Ebook;
