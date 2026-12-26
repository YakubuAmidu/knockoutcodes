// models/EbookPageModel.js

import mongoose from "mongoose";

/* =========================================================
   CONSTANTS
========================================================= */

const BLOCK_TYPES = [
  "heading",
  "paragraph",
  "quote",
  "list",
  "image",
  "divider",
];

const PAGE_LAYOUTS = ["standard", "chapter", "illustration", "blank"];

const MAX_BLOCKS = 40;
const MAX_PAGE_TEXT_LENGTH = 24000;
const MAX_LIST_ITEMS = 30;

/* =========================================================
   PAGE CONTENT BLOCK SCHEMA
========================================================= */

const blockSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: BLOCK_TYPES,
      required: [true, "Block type is required."],
    },

    /* =========================
       Text content
    ========================= */

    text: {
      type: String,
      trim: true,
      maxlength: 12000,
      default: "",
    },

    headingLevel: {
      type: Number,
      enum: [2, 3, 4],
      default: 2,
    },

    alignment: {
      type: String,
      enum: ["left", "center", "right", "justify"],
      default: "left",
    },

    /* =========================
       Lists
    ========================= */

    listStyle: {
      type: String,
      enum: ["bullet", "numbered"],
      default: "bullet",
    },

    items: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 1000,
        },
      ],

      default: [],

      validate: {
        validator(values) {
          return (
            Array.isArray(values) &&
            values.length <= MAX_LIST_ITEMS &&
            values.every(
              (value) => typeof value === "string" && value.trim().length > 0,
            )
          );
        },

        message: "Invalid page list items.",
      },
    },

    /* =========================
       Protected illustrations

       Store an asset reference,
       not a public image URL.
    ========================= */

    assetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EbookAsset",
      default: null,
    },

    alt: {
      type: String,
      trim: true,
      maxlength: 250,
      default: "",
    },

    caption: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    imageSize: {
      type: String,
      enum: ["small", "medium", "full"],
      default: "full",
    },
  },

  {
    _id: false,
    strict: "throw",
  },
);

/* =========================================================
   CONTENT BLOCK VALIDATION
========================================================= */

blockSchema.pre("validate", function () {
  const textTypes = ["heading", "paragraph", "quote"];

  if (textTypes.includes(this.type) && !this.text?.trim()) {
    this.invalidate("text", "Text content is required for this block.");
  }

  if (this.type === "list") {
    if (!Array.isArray(this.items) || this.items.length === 0) {
      this.invalidate("items", "List blocks require at least one item.");
    }
  }

  if (this.type === "image") {
    if (!this.assetId) {
      this.invalidate("assetId", "Image blocks require a protected asset.");
    }

    if (!this.alt?.trim()) {
      this.invalidate("alt", "Image blocks require alternative text.");
    }
  }

  if (this.type !== "image" && this.assetId) {
    this.invalidate("assetId", "Only image blocks may reference an asset.");
  }
});

/* =========================================================
   EBOOK PAGE SCHEMA
========================================================= */

const ebookPageSchema = new mongoose.Schema(
  {
    /* =========================
       Book relationship
    ========================= */

    ebook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ebook",
      required: [true, "EBook reference is required."],
    },

    /* =========================
       Page identity
    ========================= */

    pageNumber: {
      type: Number,
      required: [true, "Page number is required."],
      min: [1, "Page number must be at least 1."],

      validate: {
        validator: Number.isSafeInteger,
        message: "Page number must be an integer.",
      },
    },

    title: {
      type: String,
      trim: true,
      maxlength: 250,
      default: "",

      select: false,
    },

    layout: {
      type: String,
      enum: PAGE_LAYOUTS,
      default: "standard",
    },

    /* =========================
       Protected page content

       Excluded from ordinary
       database queries by default.
    ========================= */

    blocks: {
      type: [blockSchema],
      default: [],

      select: false,

      validate: {
        validator(values) {
          return Array.isArray(values) && values.length <= MAX_BLOCKS;
        },

        message: "A page cannot contain more than 40 content blocks.",
      },
    },

    /* =========================
       Admin accountability
    ========================= */

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Page creator is required."],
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
   PAGE CONTENT VALIDATION
========================================================= */

ebookPageSchema.pre("validate", function () {
  // Existing pages must be loaded with their protected
  // content when performing a complete content update.

  if (
    !this.isNew &&
    (!this.isSelected("blocks") || !this.isSelected("title"))
  ) {
    return;
  }

  const blocks = Array.isArray(this.blocks) ? this.blocks : [];

  const title = String(this.title || "").trim();

  if (this.layout === "blank") {
    if (title || blocks.length > 0) {
      this.invalidate("blocks", "Blank pages cannot contain content.");
    }

    return;
  }

  if (!title && blocks.length === 0) {
    this.invalidate("blocks", "A non-blank page requires content.");
  }

  const totalTextLength = blocks.reduce((total, block) => {
    const textLength = String(block.text || "").length;

    const captionLength = String(block.caption || "").length;

    const altLength = String(block.alt || "").length;

    const listLength = Array.isArray(block.items)
      ? block.items.reduce((sum, item) => sum + String(item || "").length, 0)
      : 0;

    return total + textLength + captionLength + altLength + listLength;
  }, title.length);

  if (totalTextLength > MAX_PAGE_TEXT_LENGTH) {
    this.invalidate(
      "blocks",
      "Page content exceeds the permitted text length.",
    );
  }
});

/* =========================================================
   DATABASE INDEXES
========================================================= */

// Prevent duplicate page numbers within the same book.

ebookPageSchema.index(
  {
    ebook: 1,
    pageNumber: 1,
  },

  {
    unique: true,
    name: "unique_ebook_page_number",
  },
);

ebookPageSchema.index({
  createdBy: 1,
  createdAt: -1,
});

/* =========================================================
   MODEL EXPORT
========================================================= */

const EbookPage =
  mongoose.models.EbookPage || mongoose.model("EbookPage", ebookPageSchema);

export default EbookPage;
