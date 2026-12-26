// models/EbookCommentModel.js

import mongoose from "mongoose";

/* =========================================================
   CONSTANTS
========================================================= */

const COMMENT_STATUSES = ["pending", "approved", "hidden", "deleted"];

const AUTHOR_ROLES = ["reader", "staff"];

const MAX_COMMENT_LENGTH = 1200;

/* =========================================================
   EBOOK DISCUSSION SCHEMA

   One shared model for comments and replies.
========================================================= */

const ebookCommentSchema = new mongoose.Schema(
  {
    ebook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ebook",
      required: [true, "Comment must belong to an eBook."],
      immutable: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Comment must belong to a user."],
      immutable: true,
    },

    // Null represents a top-level comment.
    // A reference represents a reply.

    parent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EbookComment",
      default: null,
      immutable: true,
    },

    authorRole: {
      type: String,
      enum: AUTHOR_ROLES,
      default: "reader",
      immutable: true,
    },

    body: {
      type: String,
      trim: true,
      default: "",
      maxlength: [MAX_COMMENT_LENGTH, "Comment cannot exceed 1200 characters."],
    },

    /* =========================
       MODERATION
    ========================= */

    status: {
      type: String,
      enum: COMMENT_STATUSES,
      default: "pending",
      required: true,
    },

    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    moderatedAt: {
      type: Date,
      default: null,
    },

    /* =========================
       EDITING
    ========================= */

    editedAt: {
      type: Date,
      default: null,
    },

    /* =========================
       DELETION
    ========================= */

    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    deletedAt: {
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
   VALIDATION
========================================================= */

ebookCommentSchema.pre("validate", function () {
  // A comment cannot reply to itself.

  if (this.parent && String(this.parent) === String(this._id)) {
    this.invalidate("parent", "A comment cannot reply to itself.");
  }

  const body = String(this.body || "").trim();

  if (this.status === "deleted") {
    if (body.length > 0) {
      this.invalidate("body", "Deleted comments cannot retain comment text.");
    }

    if (!this.deletedAt || !this.deletedBy) {
      this.invalidate(
        "status",
        "Deleted comments require deletion information.",
      );
    }
  } else {
    if (body.length < 2) {
      this.invalidate("body", "Comment must contain at least 2 characters.");
    }

    if (this.deletedAt || this.deletedBy) {
      this.invalidate(
        "status",
        "Active comments cannot contain deletion information.",
      );
    }
  }

  const hasModerator = Boolean(this.moderatedBy);
  const hasModeratedDate = Boolean(this.moderatedAt);

  if (hasModerator !== hasModeratedDate) {
    this.invalidate("status", "Moderation information is incomplete.");
  }

  if (this.status === "pending") {
    if (hasModerator || hasModeratedDate) {
      this.invalidate(
        "status",
        "Pending comments cannot contain moderation information.",
      );
    }
  }

  if (["approved", "hidden"].includes(this.status)) {
    if (!hasModerator || !hasModeratedDate) {
      this.invalidate(
        "status",
        "Moderated comments require an administrator and moderation date.",
      );
    }
  }
});

/* =========================================================
   DATABASE INDEXES
========================================================= */

// Public eBook discussions.

ebookCommentSchema.index({
  ebook: 1,
  status: 1,
  parent: 1,
  createdAt: -1,
});

// Replies within a discussion.

ebookCommentSchema.index({
  parent: 1,
  status: 1,
  createdAt: 1,
});

// Personal comment history.

ebookCommentSchema.index({
  user: 1,
  ebook: 1,
  createdAt: -1,
});

// Admin moderation queue.

ebookCommentSchema.index({
  status: 1,
  createdAt: -1,
});

/* =========================================================
   MODEL EXPORT
========================================================= */

const EbookComment =
  mongoose.models.EbookComment ||
  mongoose.model("EbookComment", ebookCommentSchema);

export default EbookComment;
