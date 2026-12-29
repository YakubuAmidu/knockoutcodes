import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  getTestimonial,
  getAllTestimonials,
  getAllTestimonialsAdmin,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
  approveTestimonial,
  getPublicTestimonialImage,
  getAdminTestimonialImage,
  testimonialMemberOnly,
  getMyTestimonial,
  updateMyTestimonial,
  deleteMyTestimonial,
  getMyTestimonialImage,
} from "../controllers/testimonialController.js";
import { preventAdminPurchase } from "../middleware/preventAdminPurchase.js";
import { authRequired, adminOnly } from "../middleware/authMiddleware.js";
import {
  testimonialCreateLimiter,
  testimonialsReadLimiter,
} from "../middleware/rateLimiters.js";
import { antiBot } from "../middleware/antiBotMiddleware.js";
import { testimonialImageUpload } from "../middleware/testimonialImageUpload.js";

const router = express.Router();
const testimonialAdminWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Too many testimonial edits. Please try again later." },
});


// These routes are additive. Keep the account path ahead of all parameterized admin/public routes.
const testimonialMemberWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 15,
  keyGenerator: (req) => "testimonial-member:" + String(req.user._id || req.user.id),
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Too many testimonial changes. Please try again later." },
});
router.get("/mine", authRequired, testimonialMemberOnly, testimonialsReadLimiter, getMyTestimonial);
router.get("/mine/:id/image", authRequired, testimonialMemberOnly, testimonialsReadLimiter, getMyTestimonialImage);
router.put("/mine/:id", authRequired, testimonialMemberOnly, testimonialMemberWriteLimiter,
  testimonialImageUpload,
  antiBot({ honeypotFields: ["website"], textFields: ["message"], nameFields: ["name"] }),
  updateMyTestimonial);
router.delete("/mine/:id", authRequired, testimonialMemberOnly, testimonialMemberWriteLimiter, deleteMyTestimonial);

router.get("/", testimonialsReadLimiter, getAllTestimonials);

router.get("/admin", authRequired, adminOnly, getAllTestimonialsAdmin);
router.get("/admin/:id/image", authRequired, adminOnly, testimonialsReadLimiter, getAdminTestimonialImage);
router.get("/:id/image", testimonialsReadLimiter, getPublicTestimonialImage);

router.post(
  "/",
  authRequired,
  preventAdminPurchase,
  testimonialCreateLimiter,
  testimonialImageUpload,
  antiBot({ honeypotFields: ["website"], textFields: ["message"], nameFields: ["name"] }),
  createTestimonial,
);

router.get("/:id", authRequired, adminOnly, getTestimonial);
router.put("/:id", authRequired, adminOnly, testimonialAdminWriteLimiter, testimonialImageUpload, updateTestimonial);
router.patch("/:id/approve", authRequired, adminOnly, approveTestimonial);
router.delete("/:id", authRequired, adminOnly, deleteTestimonial);

export default router;
