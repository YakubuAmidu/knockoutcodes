// models/ReviewModel.js

import mongoose from "mongoose";

/* =========================================================
   CONSTANTS
========================================================= */

const REVIEW_TYPES = ["course", "product", "membership", "ebook"];

function normalizeText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

/* =========================================================
   REVIEW SCHEMA
========================================================= */

const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Review must belong to a user"],
    },

    reviewType: {
      type: String,
      enum: REVIEW_TYPES,
      required: [true, "Review type is required"],
      trim: true,
      lowercase: true,
    },

    /* =========================
       Review targets
    ========================= */

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      default: null,
    },

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    membership: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Membership",
      default: null,
    },

    ebook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ebook",
      default: null,
    },

    /* =========================
       Rating and written review
    ========================= */

    rating: {
      type: Number,
      required: [true, "Rating is required"],
      min: [1, "Rating must be at least 1"],
      max: [5, "Rating cannot exceed 5"],
    },

    title: {
      type: String,
      trim: true,
      default: "",
      maxlength: [80, "Review title cannot exceed 80 characters"],
      set: normalizeText,
    },

    comment: {
      type: String,
      trim: true,
      default: "",

      required: [
        function () {
          return this.reviewType !== "ebook";
        },
        "Review comment is required",
      ],

      maxlength: [1000, "Review comment cannot exceed 1000 characters"],

      set: normalizeText,

      validate: {
        validator(value) {
          // Permit rating-only submissions for eBooks.
          // Existing review types still require written reviews.

          if (this.reviewType === "ebook" && !value) {
            return true;
          }

          return typeof value === "string" && value.length >= 10;
        },

        message: "Review comment must be at least 10 characters",
      },
    },

    /* =========================
       Admin moderation
    ========================= */

    isApproved: {
      type: Boolean,
      default: false,
    },
  },

  {
    timestamps: true,
  },
);

/* =========================================================
   REVIEW TARGET VALIDATION
========================================================= */

reviewSchema.pre("validate", function () {
  const targets = {
    course: Boolean(this.course),
    product: Boolean(this.product),
    membership: Boolean(this.membership),
    ebook: Boolean(this.ebook),
  };

  const targetCount = Object.values(targets).filter(Boolean).length;

  if (targetCount !== 1) {
    this.invalidate(
      "reviewType",
      "Review must belong to exactly one course, product, membership, or eBook.",
    );

    return;
  }

  if (REVIEW_TYPES.includes(this.reviewType) && !targets[this.reviewType]) {
    this.invalidate(
      this.reviewType,
      `Review must include its matching ${this.reviewType} reference.`,
    );
  }

  if (this.reviewType === "ebook" && !Number.isInteger(this.rating)) {
    this.invalidate(
      "rating",
      "EBook ratings must be whole numbers from 1 to 5.",
    );
  }
});

/* =========================================================
   EXISTING INDEXES
========================================================= */

reviewSchema.index({ reviewType: 1 });
reviewSchema.index({ course: 1 });
reviewSchema.index({ product: 1 });
reviewSchema.index({ membership: 1 });
reviewSchema.index({ isApproved: 1 });

/* =========================================================
   UNIQUE COURSE REVIEW
========================================================= */

reviewSchema.index(
  {
    user: 1,
    reviewType: 1,
    course: 1,
  },

  {
    unique: true,

    partialFilterExpression: {
      reviewType: "course",
      course: { $type: "objectId" },
    },
  },
);

/* =========================================================
   UNIQUE PRODUCT REVIEW
========================================================= */

reviewSchema.index(
  {
    user: 1,
    reviewType: 1,
    product: 1,
  },

  {
    unique: true,

    partialFilterExpression: {
      reviewType: "product",
      product: { $type: "objectId" },
    },
  },
);

/* =========================================================
   UNIQUE MEMBERSHIP REVIEW
========================================================= */

reviewSchema.index(
  {
    user: 1,
    reviewType: 1,
    membership: 1,
  },

  {
    unique: true,

    partialFilterExpression: {
      reviewType: "membership",
      membership: { $type: "objectId" },
    },
  },
);

/* =========================================================
   UNIQUE EBOOK REVIEW
========================================================= */

reviewSchema.index(
  {
    user: 1,
    reviewType: 1,
    ebook: 1,
  },

  {
    unique: true,

    partialFilterExpression: {
      reviewType: "ebook",
      ebook: { $type: "objectId" },
    },
  },
);

/* =========================================================
   REVIEW LOOKUP INDEXES
========================================================= */

reviewSchema.index({
  course: 1,
  isApproved: 1,
  createdAt: -1,
});

reviewSchema.index({
  product: 1,
  isApproved: 1,
  createdAt: -1,
});

reviewSchema.index({
  membership: 1,
  isApproved: 1,
  createdAt: -1,
});

reviewSchema.index({
  ebook: 1,
  isApproved: 1,
  createdAt: -1,
});

reviewSchema.index({
  user: 1,
  createdAt: -1,
});

reviewSchema.index({
  reviewType: 1,
  isApproved: 1,
  createdAt: -1,
});

/* =========================================================
   MODEL EXPORT
========================================================= */

const Review = mongoose.models.Review || mongoose.model("Review", reviewSchema);

export default Review;
