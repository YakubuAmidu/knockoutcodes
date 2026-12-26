// controllers/checkoutController.js
import { stripe } from "../config/stripe.js";
import mongoose from "mongoose";
import Product from "../models/ProductModel.js";
import Course from "../models/CourseModel.js";
import Enrollment from "../models/EnrollmentModel.js";
import UserSubscription from "../models/UserSubscriptionModel.js";
import Ebook from "../models/EbookModel.js";
import Order from "../models/OrderModel.js";
import {
  EBOOK_APPLICATION,
  EBOOK_PAYMENT_KIND,
  ebookMetadataScope,
  ebookWebhookConfiguration,
} from "../services/ebookWebhookFulfillment.js";

import { hasEbookPurchase, isEbookAdmin } from "../utils/ebookAccess.js";
import {
  getCourseRequiredLevel,
  isSubscriptionActive,
  membershipCoversCourse,
  normalizeAccessLevel,
} from "../utils/accessRules.js";

const asyncHandler = (fn) => async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (err) {
    next(err);
  }
};

function getFrontendUrl() {
  const url = String(
    // eslint-disable-next-line no-undef
    process.env.FRONTEND_URL ||
      // eslint-disable-next-line no-undef
      process.env.CLIENT_URL ||
      "https://silver-pasca-64a87c.netlify.app",
  ).trim();

  if (!/^https?:\/\//i.test(url)) {
    return "https://silver-pasca-64a87c.netlify.app";
  }

  return url.replace(/\/$/, "");
}

function toAbsoluteUrl(_req, maybeUrl) {
  const val = String(maybeUrl || "").trim();
  if (!val) return "";

  if (/^https:\/\//i.test(val)) return val;

  const normalized = val.startsWith("/") ? val : `/${val}`;

  const backendUrl = String(
    // eslint-disable-next-line no-undef
    process.env.BACKEND_URL ||
      // eslint-disable-next-line no-undef
      process.env.APP_BASE_URL ||
      "https://knockoutcodes.onrender.com",
  ).trim();

  if (!/^https:\/\//i.test(backendUrl)) return "";

  return `${backendUrl.replace(/\/$/, "")}${normalized}`;
}

export const createProductCheckoutSession = asyncHandler(async (req, res) => {
  const FRONTEND_URL = getFrontendUrl();
  const userId = req.user?._id || req.user?.id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "You must be logged in to checkout.",
    });
  }

  const items = Array.isArray(req.body?.items) ? req.body.items : [];

  if (!items.length) {
    return res.status(400).json({
      success: false,
      message: "No items provided for checkout.",
    });
  }

  const normalized = items.map((it) => ({
    productId: String(it.productId || ""),
    qty: Math.max(1, Math.min(99, parseInt(it.qty || 1, 10) || 1)),
  }));

  const ids = normalized
    .map((x) => x.productId)
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  if (!ids.length) {
    return res.status(400).json({
      success: false,
      message: "No valid products provided for checkout.",
    });
  }

  const products = await Product.find({
    _id: { $in: ids },
    isActive: true,
  })
    .select("title price images brand stock")
    .lean();

  const byId = new Map(products.map((p) => [String(p._id), p]));

  const line_items = normalized.map((it) => {
    const p = byId.get(it.productId);

    if (!p) {
      const err = new Error("One or more products are invalid/inactive.");
      err.statusCode = 400;
      throw err;
    }

    if (typeof p.stock === "number" && p.stock <= 0) {
      const err = new Error(`${p.title} is out of stock.`);
      err.statusCode = 400;
      throw err;
    }

    const unitAmount = Math.round(Number(p.price || 0) * 100);

    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      const err = new Error(`Invalid price for ${p.title}`);
      err.statusCode = 400;
      throw err;
    }

    const imageRaw =
      Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : "";

    const imageAbs = toAbsoluteUrl(req, imageRaw);

    return {
      quantity: it.qty,
      price_data: {
        currency: "usd",
        unit_amount: unitAmount,
        product_data: {
          name: p.title,
          images: imageAbs ? [imageAbs] : undefined,
          metadata: {
            productId: String(p._id),
            brand: p.brand || "",
          },
        },
      },
    };
  });

  const orderItemsForMetadata = normalized.map((it) => ({
    productId: it.productId,
    qty: it.qty,
  }));

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: String(userId),
    line_items,
    shipping_address_collection: {
      allowed_countries: [
        "US",
        "CA",
        "GB",
        "AU",
        "DE",
        "FR",
        "IT",
        "ES",
        "NL",
        "BE",
        "CH",
        "SE",
        "NO",
        "DK",
        "FI",
        "IE",
        "PT",
        "AT",
        "PL",
        "CZ",
        "JP",
        "KR",
        "SG",
        "NZ",
        "MX",
        "BR",
        "ZA",
        "AE",
        "GH",
        "NG",
      ],
    },
    phone_number_collection: { enabled: true },
    billing_address_collection: "auto",
    success_url:
      `${FRONTEND_URL}/product/success` +
      `?session_id={CHECKOUT_SESSION_ID}` +
      `&kind=products`,
    cancel_url:
      `${FRONTEND_URL}/product/failed` + `?canceled=true` + `&kind=products`,
    metadata: {
      type: "products",
      kind: "products",
      userId: String(userId),
      itemCount: String(items.length),
      requiresShipping: "true",
      items: JSON.stringify(orderItemsForMetadata),
    },
  });

  return res.json({
    success: true,
    url: session.url,
    id: session.id,
  });
});

export const createCourseCheckoutSession = asyncHandler(async (req, res) => {
  const FRONTEND_URL = getFrontendUrl();

  const userId = req.user?._id || req.user?.id;
  const courseId = String(req.body?.courseId || "").trim();
  const billingPlan = String(req.body?.billingPlan || "one_time").trim();

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "You must be logged in to purchase this course.",
    });
  }

  if (!courseId) {
    return res.status(400).json({
      success: false,
      message: "courseId is required.",
    });
  }

  let course = null;

  const courseSelect =
    "title price salePrice isFree isPublished thumbnail slug stripePriceId level requiredMembershipLevel allowSinglePurchase";

  if (mongoose.Types.ObjectId.isValid(courseId)) {
    course = await Course.findById(courseId).select(courseSelect).lean();
  }

  if (!course) {
    course = await Course.findOne({ slug: courseId })
      .select(courseSelect)
      .lean();
  }

  if (!course) {
    return res.status(404).json({
      success: false,
      message: `Course not found: ${courseId}`,
    });
  }

  if (course.isPublished === false) {
    return res.status(403).json({
      success: false,
      message: "This course is not published yet.",
    });
  }

  if (course.isFree) {
    return res.status(409).json({
      success: false,
      alreadyAccessible: true,
      message: "This course is free. You do not need to purchase it.",
      courseId: String(course._id),
    });
  }

  if (course.allowSinglePurchase === false) {
    return res.status(403).json({
      success: false,
      membershipRequired: true,
      message: "This course is only available through membership.",
      courseId: String(course._id),
      requiredMembershipLevel: getCourseRequiredLevel(course),
    });
  }

  const existingEnrollment = await Enrollment.findOne({
    user: userId,
    course: course._id,
    paymentStatus: "paid",
    status: { $in: ["active", "completed"] },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).lean();

  if (existingEnrollment) {
    return res.status(409).json({
      success: false,
      alreadyPurchased: true,
      message: "You already purchased this course. Open it from My Courses.",
      courseId: String(course._id),
      enrollmentId: String(existingEnrollment._id),
    });
  }

  const existingSubscription = await UserSubscription.findOne({
    user: userId,
  }).lean();

  if (isSubscriptionActive(existingSubscription)) {
    const userLevel = normalizeAccessLevel(
      existingSubscription.accessLevel || existingSubscription.membershipId,
    );

    const requiredLevel = getCourseRequiredLevel(course);

    if (membershipCoversCourse(userLevel, requiredLevel)) {
      return res.status(409).json({
        success: false,
        alreadyAccessible: true,
        message:
          "You already have access to this course through your matching active membership.",
        courseId: String(course._id),
        accessType: "membership",
        userMembershipLevel: userLevel,
        requiredMembershipLevel: requiredLevel,
      });
    }
  }

  if (billingPlan !== "one_time") {
    return res.status(400).json({
      success: false,
      message:
        "Monthly/yearly course checkout is not configured here. Use one_time for single course purchase.",
    });
  }

  const successUrl =
    `${FRONTEND_URL}/subscription/success` +
    `?session_id={CHECKOUT_SESSION_ID}` +
    `&kind=course` +
    `&courseId=${encodeURIComponent(String(course._id))}`;

  const cancelUrl =
    `${FRONTEND_URL}/subscription/failed` + `?canceled=true` + `&kind=course`;

  const metadata = {
    type: "course",
    kind: "course",
    courseId: String(course._id),
    billingPlan: "one_time",
    paymentPlan: "one-time",
    userId: String(userId),
  };

  const stripePriceId = String(course.stripePriceId || "").trim();

  if (stripePriceId) {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: String(userId),
      line_items: [{ price: stripePriceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata,
    });

    return res.json({
      success: true,
      url: session.url,
      id: session.id,
    });
  }

  const rawPrice =
    course.salePrice != null && Number(course.salePrice) > 0
      ? Number(course.salePrice)
      : Number(course.price || 0);

  const unitAmount = Math.round(rawPrice * 100);

  if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid course price.",
    });
  }

  const courseImageAbs = toAbsoluteUrl(req, course.thumbnail);

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: String(userId),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: unitAmount,
          product_data: {
            name: course.title,
            images: courseImageAbs ? [courseImageAbs] : undefined,
            metadata,
          },
        },
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata,
  });

  return res.json({
    success: true,
    url: session.url,
    id: session.id,
  });
});

/* =========================================================
   SECURE EBOOK CHECKOUT
========================================================= */

const EBOOK_CHECKOUT_DURATION_MS = 60 * 60 * 1000;

const MAX_EBOOK_CHECKOUT_ATTEMPTS = 3;

const EBOOK_ORDER_FIELDS = "+ebookCheckoutKey +ebookCheckoutExpiresAt";

/* =========================================================
   VERIFY REQUIRED DATABASE INDEX
========================================================= */

async function hasEbookCheckoutIndex() {
  const indexes = await Order.collection.indexes();

  return indexes.some((index) => {
    const fieldType = index.partialFilterExpression?.ebookCheckoutKey?.$type;

    return (
      index.name === "unique_ebook_checkout_key" &&
      index.unique === true &&
      index.key?.ebookCheckoutKey === 1 &&
      Object.keys(index.key).length === 1 &&
      (fieldType === "string" || fieldType === 2)
    );
  });
}

/* =========================================================
   VERIFY RESERVED ORDER
========================================================= */

function getReservedEbookAmount(order, userId, ebookId, checkoutKey) {
  const item = order.items?.[0];

  if (
    String(order.user) !== String(userId) ||
    order.ebookCheckoutKey !== checkoutKey ||
    order.items?.length !== 1 ||
    !item ||
    item.productType !== "ebook" ||
    item.productModel !== "Ebook" ||
    String(item.product) !== String(ebookId) ||
    item.quantity !== 1 ||
    order.paymentMethod !== "stripe" ||
    order.currency !== "USD" ||
    item.currency !== "USD" ||
    Number(order.discount || 0) !== 0 ||
    Number(order.subtotal) !== Number(order.total) ||
    Number(item.unitPrice) !== Number(order.total) ||
    !order.ebookCheckoutExpiresAt
  ) {
    return null;
  }

  const amount = Math.round(Number(order.total) * 100);

  if (!Number.isSafeInteger(amount) || amount < 50 || amount > 99_999_999) {
    return null;
  }

  return amount;
}

/* =========================================================
   VERIFY STRIPE SESSION OWNERSHIP
========================================================= */

function matchesEbookCheckoutSession(session, order, userId, ebookId, amount) {
  if (
    !session ||
    typeof session.id !== "string" ||
    !session.id.startsWith("cs_")
  ) {
    return false;
  }

  return (
    session.mode === "payment" &&
    Boolean(ebookMetadataScope(session.metadata)) &&
    session.metadata?.requiresShipping === "false" &&
    String(session.metadata?.orderId) === String(order._id) &&
    String(session.metadata?.userId) === String(userId) &&
    String(session.metadata?.ebookId) === String(ebookId) &&
    String(session.client_reference_id) === String(userId) &&
    session.currency === "usd" &&
    session.amount_subtotal === amount &&
    session.amount_total === amount
  );
}

/* =========================================================
   USER — CREATE OR RESUME EBOOK CHECKOUT
========================================================= */

export const createEbookCheckoutSession = asyncHandler(async (req, res) => {
  res.set({
    "Cache-Control": "private, no-store, max-age=0",
  });

  const currentUserId = req.user?._id || req.user?.id;

  if (!mongoose.isObjectIdOrHexString(currentUserId)) {
    return res.status(401).json({
      success: false,
      message: "Please sign in to purchase an eBook.",
    });
  }

  if (isEbookAdmin(req.user)) {
    return res.status(403).json({
      success: false,
      message: "Administrator accounts cannot purchase eBooks.",
    });
  }

  const body = req.body;

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((field) => field !== "ebookId") ||
    typeof body.ebookId !== "string" ||
    !mongoose.isObjectIdOrHexString(body.ebookId)
  ) {
    return res.status(400).json({
      success: false,
      message: "A valid eBook ID is required.",
    });
  }

  const userId = String(currentUserId).toLowerCase();

  const ebookId = body.ebookId.toLowerCase();

  const checkoutKey = `${userId}:${ebookId}`;

  try {
    /* =========================
         STRIPE CONFIGURATION
      ========================= */

    if (
      !stripe?.checkout?.sessions ||
      (process.env.NODE_ENV === "production" && !ebookWebhookConfiguration())
    ) {
      return res.status(503).json({
        success: false,
        message: "Payment service is temporarily unavailable.",
      });
    }

    /* =========================
         PREVENT EXISTING BUYERS
         FROM PAYING AGAIN
      ========================= */

    if (
      await hasEbookPurchase({
        userId,
        ebookId,
      })
    ) {
      return res.status(200).json({
        success: true,
        alreadyOwned: true,
        ebookId,
        message: "You already own this eBook.",
      });
    }

    /* =========================
         LOAD PUBLISHED BOOK
      ========================= */

    const ebook = await Ebook.findOne({
      _id: ebookId,
      status: "published",
    })
      .select("title priceInCents currency")
      .lean();

    if (!ebook) {
      return res.status(404).json({
        success: false,
        message: "This eBook is not available for purchase.",
      });
    }

    const priceInCents = ebook.priceInCents;

    if (
      ebook.currency !== "USD" ||
      !Number.isSafeInteger(priceInCents) ||
      priceInCents < 50 ||
      priceInCents > 99_999_999
    ) {
      return res.status(409).json({
        success: false,
        message: "This eBook has an invalid payment configuration.",
      });
    }

    /* =========================
         DATABASE SAFETY CHECK

         Never create a payment session if the
         required unique index is missing.
      ========================= */

    if (!(await hasEbookCheckoutIndex())) {
      return res.status(503).json({
        success: false,
        message: "EBook checkout is temporarily unavailable.",
      });
    }

    /* =========================
         CREATE OR RESUME ORDER
      ========================= */

    for (let attempt = 0; attempt < MAX_EBOOK_CHECKOUT_ATTEMPTS; attempt += 1) {
      let order = await Order.findOne({
        ebookCheckoutKey: checkoutKey,
      })
        .select(EBOOK_ORDER_FIELDS)
        .lean();

      if (!order) {
        // Recheck ownership before reserving checkout.

        if (
          await hasEbookPurchase({
            userId,
            ebookId,
          })
        ) {
          return res.status(200).json({
            success: true,
            alreadyOwned: true,
            ebookId,
            message: "You already own this eBook.",
          });
        }

        try {
          const createdOrder = await Order.create({
            user: userId,

            items: [
              {
                productType: "ebook",
                productModel: "Ebook",
                product: ebookId,
                title: ebook.title,
                quantity: 1,

                unitPrice: priceInCents / 100,

                currency: "USD",
              },
            ],

            subtotal: priceInCents / 100,

            discount: 0,

            total: priceInCents / 100,

            currency: "USD",

            paymentStatus: "pending",

            paymentMethod: "stripe",

            status: "new",

            ebookCheckoutKey: checkoutKey,

            ebookCheckoutExpiresAt: new Date(
              Date.now() + EBOOK_CHECKOUT_DURATION_MS,
            ),

            shipping: {
              required: false,
            },

            note: "Digital eBook purchase.",
          });

          order = createdOrder.toObject();
        } catch (error) {
          if (error?.code === 11000) {
            // Another request reserved checkout first.
            // Reload its existing order.
            continue;
          }

          throw error;
        }
      }

      if (["cancelled", "refunded", "on_hold"].includes(order.status)) {
        return res.status(409).json({
          success: false,

          message: "Your previous purchase requires payment review.",
        });
      }

      if (order.paymentStatus === "paid") {
        return res.status(200).json({
          success: true,
          pendingFulfillment: true,
          ebookId,
          orderId: order._id,

          message: "Your payment is being verified.",
        });
      }

      if (
        order.paymentStatus !== "pending" ||
        !["new", "processing"].includes(order.status)
      ) {
        return res.status(409).json({
          success: false,

          message: "Your existing checkout requires payment review.",
        });
      }

      const amount = getReservedEbookAmount(
        order,
        userId,
        ebookId,
        checkoutKey,
      );

      if (amount === null) {
        return res.status(409).json({
          success: false,
          message: "Your checkout reservation is invalid.",
        });
      }

      /* =========================
           CREATE STRIPE SESSION

           Stable idempotency key prevents separate
           sessions for concurrent checkout attempts.
        ========================= */

      if (!order.stripeSessionId) {
        const FRONTEND_URL = getFrontendUrl();

        const metadata = {
          type: EBOOK_PAYMENT_KIND,
          kind: EBOOK_PAYMENT_KIND,
          application: EBOOK_APPLICATION,

          userId,
          ebookId,

          orderId: String(order._id),

          requiresShipping: "false",
        };

        const expiresAt = Math.floor(
          new Date(order.ebookCheckoutExpiresAt).getTime() / 1000,
        );

        if (!Number.isSafeInteger(expiresAt)) {
          return res.status(409).json({
            success: false,
            message: "Invalid checkout expiration.",
          });
        }

        const createdSession = await stripe.checkout.sessions.create(
          {
            mode: "payment",

            payment_method_types: ["card"],

            client_reference_id: userId,

            line_items: [
              {
                quantity: 1,

                price_data: {
                  currency: "usd",

                  unit_amount: amount,

                  product_data: {
                    name: order.items[0].title,
                  },
                },
              },
            ],

            allow_promotion_codes: false,

            automatic_tax: {
              enabled: false,
            },

            adaptive_pricing: {
              enabled: false,
            },

            expires_at: expiresAt,

            metadata,

            payment_intent_data: {
              metadata,
            },

            success_url:
              `${FRONTEND_URL}/ebooks` +
              `?checkout=success` +
              `&ebookId=${ebookId}` +
              `&session_id={CHECKOUT_SESSION_ID}`,

            cancel_url:
              `${FRONTEND_URL}/ebooks` +
              `?checkout=cancelled` +
              `&ebookId=${ebookId}`,
          },

          {
            idempotencyKey: `ebook-checkout-${order._id}`,
          },
        );

        if (
          ebookMetadataScope(createdSession.metadata) !== "knockoutcodes" ||
          !matchesEbookCheckoutSession(
            createdSession,
            order,
            userId,
            ebookId,
            amount,
          )
        ) {
          return res.status(409).json({
            success: false,

            message: "Checkout verification requires payment review.",
          });
        }

        const linked = await Order.updateOne(
          {
            _id: order._id,

            ebookCheckoutKey: checkoutKey,

            paymentStatus: "pending",

            status: {
              $in: ["new", "processing"],
            },

            $or: [
              {
                stripeSessionId: {
                  $exists: false,
                },
              },
              {
                stripeSessionId: createdSession.id,
              },
            ],
          },

          {
            $set: {
              stripeSessionId: createdSession.id,

              status: "processing",
            },
          },
        );

        if (linked.matchedCount !== 1) {
          // Another process changed the order.
          // Reload it rather than creating another order.

          continue;
        }

        order.stripeSessionId = createdSession.id;
      }

      /* =========================
           RETRIEVE CURRENT SESSION

           Do not rely on a previously returned
           Stripe response for current payment state.
        ========================= */

      const session = await stripe.checkout.sessions.retrieve(
        order.stripeSessionId,
      );

      if (
        session.id !== order.stripeSessionId ||
        !matchesEbookCheckoutSession(session, order, userId, ebookId, amount)
      ) {
        return res.status(409).json({
          success: false,

          message: "Checkout verification failed.",
        });
      }

      /* =========================
           PAYMENT ALREADY SUBMITTED

           Only fulfillment may grant book access.
        ========================= */

      if (session.payment_status === "paid" || session.status === "complete") {
        return res.status(200).json({
          success: true,
          pendingFulfillment: true,

          ebookId,

          orderId: order._id,

          id: session.id,

          message: "Your payment is being verified.",
        });
      }

      /* =========================
           EXPIRED CHECKOUT

           Release a reservation only after Stripe
           confirms the session expired unpaid.
        ========================= */

      if (session.status === "expired" && session.payment_status === "unpaid") {
        await Order.updateOne(
          {
            _id: order._id,

            ebookCheckoutKey: checkoutKey,

            stripeSessionId: session.id,

            paymentStatus: "pending",

            status: {
              $in: ["new", "processing"],
            },
          },

          {
            $set: {
              paymentStatus: "failed",
              status: "cancelled",

              note: "Stripe checkout expired unpaid.",
            },

            $unset: {
              ebookCheckoutKey: 1,
            },
          },
        );

        continue;
      }

      /* =========================
           RETURN ACTIVE CHECKOUT
        ========================= */

      if (
        session.status === "open" &&
        session.payment_status === "unpaid" &&
        Number(session.expires_at) * 1000 > Date.now() &&
        typeof session.url === "string" &&
        session.url.startsWith("https://")
      ) {
        return res.status(200).json({
          success: true,

          ebookId,

          orderId: order._id,

          id: session.id,

          url: session.url,

          expiresAt: new Date(session.expires_at * 1000),

          amountInCents: amount,

          currency: "USD",
        });
      }

      return res.status(409).json({
        success: false,

        message:
          "Your checkout is currently unavailable. Please try again shortly.",
      });
    }

    return res.status(409).json({
      success: false,

      message: "Checkout is being prepared. Please try again shortly.",
    });
  } catch {
    // Preserve the reservation if the result of a
    // Stripe request is uncertain. Never risk creating
    // another payment session blindly.

    return res.status(503).json({
      success: false,

      message:
        "Unable to prepare checkout right now. Please try again shortly.",
    });
  }
});
