// models/EbookUserModel.js

import mongoose from "mongoose";

/* =========================================================
   CONSTANTS
========================================================= */

const PURCHASE_STATUSES = ["none", "active", "revoked"];

const REVOCATION_REASONS = ["", "refund", "dispute", "other"];

const MAX_BOOKMARKS = 200;

/* =========================================================
   PURCHASE ACCESS SCHEMA
========================================================= */

const purchaseSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: PURCHASE_STATUSES,
      default: "none",
    },

    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    grantedAt: {
      type: Date,
      default: null,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    revocationReason: {
      type: String,
      enum: REVOCATION_REASONS,
      default: "",
    },
  },

  {
    _id: false,
    strict: "throw",
  },
);

/* =========================================================
   PURCHASE VALIDATION
========================================================= */

purchaseSchema.pre("validate", function () {
  if (this.status === "none") {
    if (
      this.order ||
      this.grantedAt ||
      this.revokedAt ||
      this.revocationReason
    ) {
      this.invalidate(
        "status",
        "Unpurchased books cannot have purchase access.",
      );
    }

    return;
  }

  if (!this.order) {
    this.invalidate("order", "Purchase access requires an order reference.");
  }

  if (!this.grantedAt) {
    this.invalidate("grantedAt", "Purchase access requires a grant date.");
  }

  if (this.status === "active") {
    if (this.revokedAt || this.revocationReason) {
      this.invalidate(
        "status",
        "Active purchases cannot contain revocation details.",
      );
    }
  }

  if (this.status === "revoked") {
    if (!this.revokedAt) {
      this.invalidate(
        "revokedAt",
        "Revoked purchases require a revocation date.",
      );
    }

    if (!this.revocationReason) {
      this.invalidate("revocationReason", "A revocation reason is required.");
    }

    if (this.grantedAt && this.revokedAt && this.revokedAt < this.grantedAt) {
      this.invalidate(
        "revokedAt",
        "Revocation cannot occur before access was granted.",
      );
    }
  }
});

/* =========================================================
   READING PROGRESS SCHEMA
========================================================= */

const readingSchema = new mongoose.Schema(
  {
    // Page 0 represents the front cover.

    lastPage: {
      type: Number,
      default: 0,
      min: 0,

      validate: {
        validator: Number.isSafeInteger,
        message: "Last page must be an integer.",
      },
    },

    furthestPage: {
      type: Number,
      default: 0,
      min: 0,

      validate: {
        validator: Number.isSafeInteger,
        message: "Furthest page must be an integer.",
      },
    },

    bookmarks: {
      type: [Number],
      default: [],

      validate: {
        validator(values) {
          return (
            Array.isArray(values) &&
            values.length <= MAX_BOOKMARKS &&
            values.every(
              (value) => Number.isSafeInteger(value) && value >= 1,
            ) &&
            new Set(values).size === values.length
          );
        },

        message: "Invalid or duplicate bookmarks.",
      },
    },

    lastReadAt: {
      type: Date,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },
  },

  {
    _id: false,
    strict: "throw",
  },
);

/* =========================================================
   READING VALIDATION
========================================================= */

readingSchema.pre("validate", function () {
  if (this.lastPage > this.furthestPage) {
    this.invalidate(
      "lastPage",
      "Last page cannot exceed the furthest page reached.",
    );
  }
});

/* =========================================================
   SHARED EBOOK USER SCHEMA
========================================================= */

const ebookUserSchema = new mongoose.Schema(
  {
    /* =========================
       Relationships
    ========================= */

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required."],

      immutable: true,
    },

    ebook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ebook",
      required: [true, "EBook reference is required."],

      immutable: true,
    },

    /* =========================
       Purchase authorization

       Server-managed only.
    ========================= */

    purchase: {
      type: purchaseSchema,
      default: () => ({}),

      select: false,
    },

    /* =========================
       Personal reading data
    ========================= */

    reading: {
      type: readingSchema,
      default: () => ({}),

      select: false,
    },

    /* =========================
       Engagement
    ========================= */

    isLiked: {
      type: Boolean,
      default: false,
    },

    likedAt: {
      type: Date,
      default: null,
    },

    isFavorite: {
      type: Boolean,
      default: false,
    },

    favoritedAt: {
      type: Date,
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
   DATABASE INDEXES
========================================================= */

// Only one record per user and eBook.

ebookUserSchema.index(
  {
    user: 1,
    ebook: 1,
  },

  {
    unique: true,
    name: "unique_user_ebook",
  },
);

// Purchased book library.

ebookUserSchema.index({
  user: 1,
  "purchase.status": 1,
  "reading.lastReadAt": -1,
});

// Reader statistics.

ebookUserSchema.index({
  ebook: 1,
  "purchase.status": 1,
});

// Like statistics.

ebookUserSchema.index({
  ebook: 1,
  isLiked: 1,
});

// Personal favorites.

ebookUserSchema.index({
  user: 1,
  isFavorite: 1,
});

// Refund and order lookups.

ebookUserSchema.index({
  "purchase.order": 1,
});

/* =========================================================
   MODEL EXPORT
========================================================= */

const EbookUser =
  mongoose.models.EbookUser || mongoose.model("EbookUser", ebookUserSchema);

export default EbookUser;
