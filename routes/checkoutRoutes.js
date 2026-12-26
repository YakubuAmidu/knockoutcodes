// routes/checkoutRoutes.js
import express from "express";
import {
  createProductCheckoutSession,
  createCourseCheckoutSession,
  createEbookCheckoutSession,
} from "../controllers/checkoutController.js";
import { preventAdminPurchase } from "../middleware/preventAdminPurchase.js";
import { authRequired } from "../middleware/authMiddleware.js";

const router = express.Router();

// Product checkout — logged-in users only, admins blocked
router.post(
  "/products",
  authRequired,
  preventAdminPurchase,
  createProductCheckoutSession,
);

// Course checkout (✅ Must be logged in)
router.post(
  "/courses",
  authRequired,
  preventAdminPurchase,
  createCourseCheckoutSession,
);

// Keep digital checkout disabled until its complete test flow is verified.
function requireEbookCheckoutEnabled(_req, res, next) {
  if (process.env.EBOOK_CHECKOUT_ENABLED !== "true") {
    res.set("Cache-Control", "private, no-store");
    return res.status(503).json({
      success: false,
      message: "Online eBook purchasing is temporarily unavailable.",
    });
  }
  return next();
}

router.post(
  "/ebooks",
  authRequired,
  preventAdminPurchase,
  requireEbookCheckoutEnabled,
  createEbookCheckoutSession,
);

export default router;
