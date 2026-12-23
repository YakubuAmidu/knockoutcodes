import { rateLimit } from "express-rate-limit";
import { security, passkeyOptions } from "../controllers/signInMethods.js";
import { keyLogin } from "../controllers/authController.js";
// routes/authRoutes.js
import express from "express";
import {
  login,
  register,
  logoutUser,
  refresh,
  me,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerificationEmail,
} from "../controllers/authController.js";

import { authRequired } from "../middleware/authMiddleware.js";
import { requireCsrf, issueCsrf } from "../middleware/csrfMiddleware.js";
import { authShield } from "../middleware/securityShield.js";

const router = express.Router();

router.get("/csrf", issueCsrf);
const limit = (n) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: n,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please try again in 15 minutes.",
    },
  });
router.post(
  [
    "/login",
    "/register",
    "/resend-verification",
    "/passkey/options",
    "/passkey/login",
    "/sign-in-methods",
  ],
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
);
router.post(["/register", "/resend-verification"], limit(10));
router.post(["/login", "/passkey/options", "/passkey/login"], limit(45));
router.post("/passkey/options", ...authShield, passkeyOptions);
router.post("/passkey/login", ...authShield, keyLogin);
router.post(
  "/sign-in-methods",
  ...authShield,
  authRequired,
  limit(45),
  security,
);

/**
 * Verify email
 * GET /api/v1/auth/verify-email/:token
 */
router.get("/verify-email/:token", verifyEmail);

router.post("/register", ...authShield, register);

/**
 * Resend email verification
 * POST /api/v1/auth/resend-verification
 */
router.post("/resend-verification", ...authShield, resendVerificationEmail);

router.post("/login", ...authShield, login);

router.post("/forgot-password", ...authShield, forgotPassword);

router.post("/reset-password/:token", ...authShield, resetPassword);

router.post("/refresh", refresh);

router.get("/me", authRequired, me);

router.post("/logout", requireCsrf, logoutUser);

export default router;
