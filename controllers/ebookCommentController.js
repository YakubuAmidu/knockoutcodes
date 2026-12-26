// controllers/ebookCommentController.js

import mongoose from "mongoose";

import EbookComment from "../models/EbookCommentModel.js";

import { isEbookAdmin, getEbookReaderAccess } from "../utils/ebookAccess.js";

/* =========================================================
   CONFIGURATION
========================================================= */

const MAX_COMMENT_LENGTH = 1200;
const MAX_LIMIT = 50;

const COMMENT_STATUSES = new Set(["pending", "approved", "hidden", "deleted"]);

/* =========================================================
   ERROR HANDLING
========================================================= */

class CommentError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function handleRequest(handler) {
  return async (req, res) => {
    res.set({
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    });

    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof CommentError) {
        return res.status(error.statusCode).json({
          success: false,
          message: error.message,
        });
      }

      if (error?.name === "VersionError") {
        return res.status(409).json({
          success: false,
          message:
            "This comment was updated concurrently. Refresh and try again.",
        });
      }

      if (error?.name === "ValidationError" || error?.name === "CastError") {
        return res.status(400).json({
          success: false,
          message: "Invalid comment data.",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Unable to complete the comment request.",
      });
    }
  };
}

/* =========================================================
   AUTHORIZATION
========================================================= */

function getUserId(user) {
  return user?._id || user?.id;
}

function isValidId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function requireUser(req) {
  const userId = getUserId(req.user);

  if (!isValidId(userId)) {
    throw new CommentError(401, "Please sign in to continue.");
  }

  return userId;
}

function requireAdmin(req) {
  const userId = requireUser(req);

  if (!isEbookAdmin(req.user)) {
    throw new CommentError(403, "Administrator access is required.");
  }

  return userId;
}

function requireId(value, name = "ID") {
  if (!isValidId(value)) {
    throw new CommentError(400, `Invalid ${name}.`);
  }

  return value;
}

async function requireBookAccess(req, ebookId) {
  const access = await getEbookReaderAccess({
    ebookId,
    user: req.user,
  });

  if (!access) {
    throw new CommentError(404, "eBook not found.");
  }

  return access;
}

async function requireDiscussionAccess(req, ebookId) {
  const access = await requireBookAccess(req, ebookId);

  if (!isEbookAdmin(req.user) && !access.purchased) {
    throw new CommentError(403, "Purchase this eBook to join its discussion.");
  }

  return access;
}

/* =========================================================
   INPUT VALIDATION
========================================================= */

function validateFields(body, allowedFields, requiredFields = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new CommentError(400, "Invalid request data.");
  }

  const allowed = new Set(allowedFields);

  if (Object.keys(body).some((key) => !allowed.has(key))) {
    throw new CommentError(400, "Unsupported request fields.");
  }

  for (const field of requiredFields) {
    if (!Object.hasOwn(body, field)) {
      throw new CommentError(400, `${field} is required.`);
    }
  }
}

function normalizeComment(value) {
  if (typeof value !== "string") {
    throw new CommentError(400, "Comment must be text.");
  }

  const normalized = value.replace(/\r\n?/g, "\n").trim();

  if (normalized.length < 2 || normalized.length > MAX_COMMENT_LENGTH) {
    throw new CommentError(
      400,
      `Comment must contain between 2 and ${MAX_COMMENT_LENGTH} characters.`,
    );
  }

  return normalized;
}

function getPagination(query = {}) {
  const rawPage = query.page ?? "1";
  const rawLimit = query.limit ?? "15";

  if (
    typeof rawPage !== "string" ||
    typeof rawLimit !== "string" ||
    !/^[1-9]\d*$/.test(rawPage) ||
    !/^[1-9]\d*$/.test(rawLimit)
  ) {
    throw new CommentError(400, "Invalid pagination parameters.");
  }

  const page = Number(rawPage);
  const limit = Number(rawLimit);

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page > 1000 ||
    limit > MAX_LIMIT
  ) {
    throw new CommentError(400, "Pagination limit exceeded.");
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

/* =========================================================
   THREAD VALIDATION

   Only one level of replies is permitted.
========================================================= */

async function requireApprovedParent(ebookId, parentId) {
  const parent = await EbookComment.exists({
    _id: parentId,
    ebook: ebookId,
    parent: null,
    status: "approved",
  });

  if (!parent) {
    throw new CommentError(404, "Discussion thread is unavailable.");
  }
}

/* =========================================================
   SAFE COMMENT SERIALIZATION
========================================================= */

function serializeComment(
  comment,
  user,
  { canParticipate = false, replyCount = 0 } = {},
) {
  const userId = getUserId(user);
  const authorId = comment.user?._id;

  const admin = isEbookAdmin(user);

  const isMine = Boolean(
    userId && authorId && String(userId) === String(authorId),
  );

  const deleted = comment.status === "deleted";

  const result = {
    _id: comment._id,
    ebook: comment.ebook?._id || comment.ebook,
    parent: comment.parent || null,

    author: {
      name: comment.user?.name || "Former member",

      role: comment.authorRole,
      isStaff: comment.authorRole === "staff",
    },

    body: deleted ? "" : comment.body,

    status: comment.status,

    isMine,

    canEdit: Boolean(
      !deleted &&
      isMine &&
      canParticipate &&
      (comment.authorRole !== "staff" || admin),
    ),

    canDelete: Boolean(!deleted && (isMine || admin)),

    replyCount,

    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    editedAt: comment.editedAt || null,
  };

  if (admin) {
    result.moderation = {
      moderatedBy: comment.moderatedBy || null,
      moderatedAt: comment.moderatedAt || null,
      deletedBy: comment.deletedBy || null,
      deletedAt: comment.deletedAt || null,
    };

    result.author.id = authorId || null;
  }

  return result;
}

async function getCommentRecord(ebookId, commentId, userFilter) {
  const filter = {
    _id: commentId,
    ebook: ebookId,
  };

  if (userFilter) {
    filter.user = userFilter;
  }

  const comment = await EbookComment.findOne(filter);

  if (!comment) {
    throw new CommentError(404, "Comment not found.");
  }

  return comment;
}

/* =========================================================
   PUBLIC / CUSTOMER — GET DISCUSSIONS

   Supports:
   scope=public
   scope=mine

   Optional:
   parentId
   page
   limit
========================================================= */

export const getEbookComments = handleRequest(async (req, res) => {
  const ebookId = requireId(req.params.id, "eBook ID");

  const scope = req.query.scope ?? "public";
  const parentId = req.query.parentId;

  if (!["public", "mine"].includes(scope)) {
    throw new CommentError(400, "Invalid discussion scope.");
  }

  const userId = scope === "mine" ? requireUser(req) : getUserId(req.user);

  if (parentId !== undefined) {
    requireId(parentId, "parent comment ID");
  }

  const pagination = getPagination(req.query);

  const access = await requireBookAccess(req, ebookId);

  const filter = {
    ebook: ebookId,
  };

  if (scope === "mine") {
    filter.user = userId;
    filter.status = {
      $ne: "deleted",
    };

    if (parentId !== undefined) {
      filter.parent = parentId;
    }
  } else {
    filter.status = "approved";
    filter.parent = parentId ?? null;

    if (parentId !== undefined) {
      await requireApprovedParent(ebookId, parentId);
    }
  }

  const sort =
    parentId !== undefined
      ? { createdAt: 1, _id: 1 }
      : { createdAt: -1, _id: -1 };

  const [comments, total] = await Promise.all([
    EbookComment.find(filter)
      .populate("user", "name")
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),

    EbookComment.countDocuments(filter),
  ]);

  // Count approved replies for visible root comments.

  const rootIds = comments
    .filter((comment) => !comment.parent && comment.status === "approved")
    .map((comment) => comment._id);

  const replyCounts = new Map();

  if (rootIds.length > 0) {
    const counts = await EbookComment.aggregate([
      {
        $match: {
          ebook: new mongoose.Types.ObjectId(ebookId),

          parent: {
            $in: rootIds,
          },

          status: "approved",
        },
      },

      {
        $group: {
          _id: "$parent",
          count: {
            $sum: 1,
          },
        },
      },
    ]);

    for (const entry of counts) {
      replyCounts.set(String(entry._id), entry.count);
    }
  }

  const canParticipate = access.purchased || isEbookAdmin(req.user);

  return res.status(200).json({
    success: true,

    data: comments.map((comment) =>
      serializeComment(comment, req.user, {
        canParticipate,

        replyCount: replyCounts.get(String(comment._id)) || 0,
      }),
    ),

    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  });
});

/* =========================================================
   USER / ADMIN — CREATE COMMENT OR REPLY
========================================================= */

export const createEbookComment = handleRequest(async (req, res) => {
  const userId = requireUser(req);

  const ebookId = requireId(req.params.id, "eBook ID");

  validateFields(req.body, ["body", "parentId"], ["body"]);

  const body = normalizeComment(req.body.body);

  const parentId = req.body.parentId ?? null;

  if (parentId !== null) {
    requireId(parentId, "parent comment ID");
  }

  await requireDiscussionAccess(req, ebookId);

  if (parentId !== null) {
    await requireApprovedParent(ebookId, parentId);
  }

  const admin = isEbookAdmin(req.user);

  const comment = new EbookComment({
    ebook: ebookId,
    user: userId,
    parent: parentId,

    body,

    authorRole: admin ? "staff" : "reader",

    status: admin ? "approved" : "pending",

    moderatedBy: admin ? userId : null,

    moderatedAt: admin ? new Date() : null,
  });

  await comment.save();

  await comment.populate("user", "name");

  return res.status(201).json({
    success: true,

    message: admin
      ? "Discussion response published."
      : "Your comment was submitted for approval.",

    data: serializeComment(comment, req.user, {
      canParticipate: true,
    }),
  });
});

/* =========================================================
   USER / ADMIN — EDIT OWN COMMENT

   Administrators cannot edit other users' comments.
========================================================= */

export const updateEbookComment = handleRequest(async (req, res) => {
  const userId = requireUser(req);

  const ebookId = requireId(req.params.id, "eBook ID");

  const commentId = requireId(req.params.commentId, "comment ID");

  validateFields(req.body, ["body"], ["body"]);

  const body = normalizeComment(req.body.body);

  await requireDiscussionAccess(req, ebookId);

  const comment = await getCommentRecord(ebookId, commentId, userId);

  if (comment.status === "deleted") {
    throw new CommentError(404, "Comment not found.");
  }

  const admin = isEbookAdmin(req.user);

  if (comment.authorRole === "staff" && !admin) {
    throw new CommentError(403, "Staff authorization is required.");
  }

  if (comment.body !== body) {
    comment.body = body;
    comment.editedAt = new Date();

    const staffResponse = admin && comment.authorRole === "staff";

    // Edited customer comments require approval again.

    comment.status = staffResponse ? "approved" : "pending";

    comment.moderatedBy = staffResponse ? userId : null;

    comment.moderatedAt = staffResponse ? new Date() : null;

    await comment.save();
  }

  await comment.populate("user", "name");

  return res.status(200).json({
    success: true,

    message:
      comment.status === "pending"
        ? "Comment updated and submitted for approval."
        : "Comment updated successfully.",

    data: serializeComment(comment, req.user, {
      canParticipate: true,
    }),
  });
});

/* =========================================================
   USER / ADMIN — DELETE COMMENT

   Owners may delete their previous comments even
   if they no longer have purchase access.
========================================================= */

export const deleteEbookComment = handleRequest(async (req, res) => {
  const userId = requireUser(req);

  const ebookId = requireId(req.params.id, "eBook ID");

  const commentId = requireId(req.params.commentId, "comment ID");

  const admin = isEbookAdmin(req.user);

  const comment = await getCommentRecord(
    ebookId,
    commentId,

    admin ? null : userId,
  );

  if (comment.status !== "deleted") {
    comment.status = "deleted";
    comment.body = "";
    comment.deletedBy = userId;
    comment.deletedAt = new Date();

    await comment.save();
  }

  return res.status(200).json({
    success: true,
    message: "Comment deleted successfully.",
  });
});

/* =========================================================
   ADMIN — GET MODERATION QUEUE
========================================================= */

export const getAdminEbookComments = handleRequest(async (req, res) => {
  requireAdmin(req);

  const pagination = getPagination(req.query);

  const status = req.query.status ?? "pending";

  if (status !== "all" && !COMMENT_STATUSES.has(status)) {
    throw new CommentError(400, "Invalid moderation status.");
  }

  const filter = {};

  if (status !== "all") {
    filter.status = status;
  }

  if (req.query.ebookId !== undefined) {
    filter.ebook = requireId(req.query.ebookId, "eBook ID");
  }

  const [comments, total] = await Promise.all([
    EbookComment.find(filter)
      .populate("user", "name")
      .populate("ebook", "title slug status")
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),

    EbookComment.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,

    data: comments.map((comment) => ({
      ...serializeComment(comment, req.user, {
        canParticipate: true,
      }),

      book: comment.ebook
        ? {
            _id: comment.ebook._id,
            title: comment.ebook.title,
            slug: comment.ebook.slug,
            status: comment.ebook.status,
          }
        : null,
    })),

    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  });
});

/* =========================================================
   ADMIN — APPROVE OR HIDE COMMENT
========================================================= */

export const moderateEbookComment = handleRequest(async (req, res) => {
  const adminId = requireAdmin(req);

  const ebookId = requireId(req.params.id, "eBook ID");

  const commentId = requireId(req.params.commentId, "comment ID");

  validateFields(req.body, ["status"], ["status"]);

  const { status } = req.body;

  if (!["approved", "hidden"].includes(status)) {
    throw new CommentError(400, "Invalid moderation action.");
  }

  const comment = await getCommentRecord(ebookId, commentId);

  if (comment.status === "deleted") {
    throw new CommentError(409, "Deleted comments cannot be restored.");
  }

  if (status === "approved" && comment.parent) {
    await requireApprovedParent(ebookId, comment.parent);
  }

  if (comment.status !== status) {
    comment.status = status;
    comment.moderatedBy = adminId;
    comment.moderatedAt = new Date();

    await comment.save();
  }

  await comment.populate("user", "name");

  return res.status(200).json({
    success: true,

    message:
      status === "approved"
        ? "Comment approved successfully."
        : "Comment hidden successfully.",

    data: serializeComment(comment, req.user, {
      canParticipate: true,
    }),
  });
});

/* =========================================================
   EXPORTS
========================================================= */

export default {
  getEbookComments,
  createEbookComment,
  updateEbookComment,
  deleteEbookComment,
  getAdminEbookComments,
  moderateEbookComment,
};
