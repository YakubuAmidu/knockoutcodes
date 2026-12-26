// routes/ebookRoutes.js

import express from "express";

/* =========================================================
   AUTHENTICATION AND SECURITY
========================================================= */

import { authRequired, adminOnly } from "../middleware/authMiddleware.js";

import {
  ebookReadLimiter,
  ebookEngagementLimiter,
  ebookCommentLimiter,
  ebookAdminWriteLimiter,
  ebookUploadLimiter,
} from "../middleware/rateLimiters.js";

/* =========================================================
   EBOOK CONTROLLER
========================================================= */

import {
  getEbooks,
  getEbookBySlug,
  getAdminEbooks,
  getAdminEbook,
  createEbook,
  updateEbook,
  publishEbook,
  archiveEbook,
  deleteDraftEbook,
} from "../controllers/ebookController.js";

/* =========================================================
   EBOOK PAGE CONTROLLER
========================================================= */

import {
  getEbookReader,
  getEbookPage,
  getAdminEbookPages,
  getAdminEbookPage,
  createEbookPage,
  prepareBeginnerEdition,
  updateEbookPage,
  deleteEbookPage,
  reorderEbookPages,
} from "../controllers/ebookPageController.js";

/* =========================================================
   EBOOK ASSET CONTROLLER
========================================================= */

import {
  uploadEbookImage,
  uploadEbookAsset,
  getEbookAsset,
  getAdminEbookAssets,
  deleteEbookAsset,
} from "../controllers/ebookAssetController.js";

/* =========================================================
   EBOOK USER CONTROLLER
========================================================= */

import {
  getMyEbookState,
  updateEbookEngagement,
  updateEbookReading,
  updateEbookBookmark,
  getMyEbooks,
} from "../controllers/ebookUserController.js";

/* =========================================================
   EBOOK COMMENT CONTROLLER
========================================================= */

import {
  getEbookComments,
  createEbookComment,
  updateEbookComment,
  deleteEbookComment,
  getAdminEbookComments,
  moderateEbookComment,
} from "../controllers/ebookCommentController.js";

const router = express.Router();

/* =========================================================
   ADMIN SECURITY GATE

   All routes beginning with /admin require
   authentication and administrator authorization.
========================================================= */

router.use("/admin", authRequired, adminOnly);

/* =========================================================
   ADMIN — EBOOK MANAGEMENT
========================================================= */

// List all eBooks, including drafts and archived books.

router.get("/admin/all", ebookReadLimiter, getAdminEbooks);

// Central comment moderation queue.
// Keep this before the dynamic /admin/:id route.

router.get("/admin/comments", ebookReadLimiter, getAdminEbookComments);

// Create an eBook.

router.post("/admin", ebookAdminWriteLimiter, createEbook);

// Get an individual eBook.

router.get("/admin/:id", ebookReadLimiter, getAdminEbook);

// Update eBook information.

router.patch("/admin/:id", ebookAdminWriteLimiter, updateEbook);

// Publish an eBook.

router.patch("/admin/:id/publish", ebookAdminWriteLimiter, publishEbook);

// Archive an eBook.

router.patch("/admin/:id/archive", ebookAdminWriteLimiter, archiveEbook);

// The existing /admin authentication and authorization gate applies.
router.delete("/admin/:id", ebookAdminWriteLimiter, deleteDraftEbook);

/* =========================================================
   ADMIN — PAGE MANAGEMENT
========================================================= */

// Get all pages.

router.get("/admin/:id/pages", ebookReadLimiter, getAdminEbookPages);

// Create a page.

router.post("/admin/:id/pages", ebookAdminWriteLimiter, createEbookPage);

// Protected one-time preparation of the current beginner draft.
// The existing /admin authentication and administrator gate applies.
router.post(
  "/admin/:id/prepare-beginner-edition",
  ebookAdminWriteLimiter,
  prepareBeginnerEdition,
);

// Reorder pages.
// Must appear before the dynamic pageId PATCH route.

router.patch(
  "/admin/:id/pages/reorder",
  ebookAdminWriteLimiter,
  reorderEbookPages,
);

// Get an individual page.

router.get("/admin/:id/pages/:pageId", ebookReadLimiter, getAdminEbookPage);

// Update a page.

router.patch(
  "/admin/:id/pages/:pageId",
  ebookAdminWriteLimiter,
  updateEbookPage,
);

// Delete a page.

router.delete(
  "/admin/:id/pages/:pageId",
  ebookAdminWriteLimiter,
  deleteEbookPage,
);

/* =========================================================
   ADMIN — IMAGE AND COVER MANAGEMENT
========================================================= */

// List images belonging to an eBook.

router.get("/admin/:id/assets", ebookReadLimiter, getAdminEbookAssets);

// Upload front cover, back cover or interior image.
//
// Authentication and administrator authorization
// have already run before the upload middleware.

router.post(
  "/admin/:id/assets",
  ebookUploadLimiter,
  uploadEbookImage,
  uploadEbookAsset,
);

// Delete an unused image.

router.delete(
  "/admin/:id/assets/:assetId",
  ebookAdminWriteLimiter,
  deleteEbookAsset,
);

/* =========================================================
   ADMIN — COMMENT MODERATION
========================================================= */

router.patch(
  "/admin/:id/comments/:commentId/moderate",
  ebookAdminWriteLimiter,
  moderateEbookComment,
);

/* =========================================================
   CUSTOMER — PERSONAL LIBRARY
========================================================= */

// Supports purchased, favorite and liked books.

router.get("/my/library", authRequired, ebookReadLimiter, getMyEbooks);

/* =========================================================
   PUBLIC — EBOOK STORE
========================================================= */

// List published books.

router.get("/", ebookReadLimiter, getEbooks);

// Get published book details by slug.

router.get("/slug/:slug", ebookReadLimiter, getEbookBySlug);

// Deliver an authorized cover or interior image.

router.get("/assets/:assetId", ebookReadLimiter, getEbookAsset);

/* =========================================================
   PUBLIC / CUSTOMER / ADMIN — EBOOK READER

   Public users receive free preview access.
   Verified buyers receive full access.
   Administrators receive management preview access.
========================================================= */

// Reader metadata and authorization.

router.get("/:id/reader", ebookReadLimiter, getEbookReader);

// Deliver only the requested authorized page.

router.get("/:id/reader/pages/:pageNumber", ebookReadLimiter, getEbookPage);

/* =========================================================
   CUSTOMER — READING AND ENGAGEMENT
========================================================= */

// Personal eBook state.

router.get("/:id/me", authRequired, ebookReadLimiter, getMyEbookState);

// Likes and favorites.

router.patch(
  "/:id/engagement",
  authRequired,
  ebookEngagementLimiter,
  updateEbookEngagement,
);

// Save reading position.

router.patch(
  "/:id/reading",
  authRequired,
  ebookEngagementLimiter,
  updateEbookReading,
);

// Add or remove a bookmark.

router.patch(
  "/:id/bookmarks",
  authRequired,
  ebookEngagementLimiter,
  updateEbookBookmark,
);

/* =========================================================
   EBOOK DISCUSSIONS
========================================================= */

// Get public discussions or personal comments.

router.get("/:id/comments", ebookReadLimiter, getEbookComments);

// Create a comment or reply.

router.post(
  "/:id/comments",
  authRequired,
  ebookCommentLimiter,
  createEbookComment,
);

// Edit an owned comment.

router.patch(
  "/:id/comments/:commentId",
  authRequired,
  ebookCommentLimiter,
  updateEbookComment,
);

// Owners and administrators use the same deletion endpoint.

router.delete(
  "/:id/comments/:commentId",
  authRequired,
  ebookEngagementLimiter,
  deleteEbookComment,
);

/* =========================================================
   EXPORT
========================================================= */

export default router;
