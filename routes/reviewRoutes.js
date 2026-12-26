// routes/reviewRoutes.js

import express from "express";

import {
  createReview,
  getReviews,
  getReviewById,
  getMyEbookReview,
  updateReview,
  deleteReview,
  getAdminReviews,
  approveReview,
  unapproveReview,
} from "../controllers/reviewController.js";

import { preventAdminPurchase } from "../middleware/preventAdminPurchase.js";

import {
  authRequired,
  optionalAuth,
  adminOnly,
} from "../middleware/authMiddleware.js";

import { reviewCreateLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();

/* =========================================================
   SHARED REVIEW MUTATION LIMITER
========================================================= */

const limitUserReviewMutation = (req, res, next) => {
  const role = String(req.user?.role || "")
    .trim()
    .toLowerCase();

  if (["admin", "superadmin"].includes(role)) {
    return next();
  }

  return reviewCreateLimiter(req, res, next);
};

/* =========================================================
   PRIVATE RESPONSE PROTECTION
========================================================= */

const privateResponse = (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");

  return next();
};

/* =========================================================
   PUBLIC REVIEWS
========================================================= */

router.get("/", getReviews);

router.get(
  "/my/ebook/:ebookId",
  privateResponse,
  authRequired,
  getMyEbookReview,
);

/* =========================================================
   ADMIN REVIEW MANAGEMENT
========================================================= */

router.get(
  "/admin/all",
  privateResponse,
  authRequired,
  adminOnly,
  getAdminReviews,
);

router.patch(
  "/admin/:id/approve",
  privateResponse,
  authRequired,
  adminOnly,
  approveReview,
);

router.patch(
  "/admin/:id/unapprove",
  privateResponse,
  authRequired,
  adminOnly,
  unapproveReview,
);

/* =========================================================
   CREATE REVIEW
========================================================= */

router.post(
  "/",
  privateResponse,
  authRequired,
  preventAdminPurchase,
  reviewCreateLimiter,
  createReview,
);

/* =========================================================
   INDIVIDUAL REVIEW OPERATIONS
========================================================= */

router
  .route("/:id")

  .get(privateResponse, optionalAuth, getReviewById)

  .put(privateResponse, authRequired, limitUserReviewMutation, updateReview)

  .delete(privateResponse, authRequired, limitUserReviewMutation, deleteReview);

export default router;
