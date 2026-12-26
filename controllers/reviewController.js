// controllers/reviewController.js

import mongoose from "mongoose";

import Review from "../models/ReviewModel.js";
import Course from "../models/CourseModel.js";
import Product from "../models/ProductModel.js";
import Enrollment from "../models/EnrollmentModel.js";
import Order from "../models/OrderModel.js";
import UserSubscription from "../models/UserSubscriptionModel.js";
import Membership from "../models/MembershipModel.js";
import Ebook from "../models/EbookModel.js";

import { hasEbookPurchase } from "../utils/ebookAccess.js";

/* =========================================================
   CONSTANTS AND SHARED HELPERS
========================================================= */

const REVIEW_TYPES = ["course", "product", "membership", "ebook"];

const TARGET_MODELS = {
  course: Course,
  product: Product,
  membership: Membership,
};

const TARGET_LABELS = {
  course: "Course",
  product: "Product",
  membership: "Membership",
  ebook: "EBook",
};

const isValidObjectId = (id) => mongoose.isObjectIdOrHexString(id);

const normalizeText = (value = "") => String(value).trim().replace(/\s+/g, " ");

const getUserId = (req) => req.user?._id || req.user?.id;

const isAdmin = (req) =>
  ["admin", "superadmin"].includes(
    String(req.user?.role || "")
      .trim()
      .toLowerCase(),
  );

const normalizeLevel = (value) => {
  const level = String(value || "")
    .trim()
    .toLowerCase();

  return level === "advanced" ? "advance" : level;
};

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const fail = (res, status, message) =>
  res.status(status).json({
    success: false,
    message,
  });

function handleError(res, error, fallback) {
  if (error?.code === 11000) {
    return fail(res, 409, "You have already reviewed this item.");
  }

  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return fail(res, 400, "Invalid review data.");
  }

  return fail(res, 500, fallback);
}

function getPagination(page, limit, maximumLimit = 50) {
  const safePage = Math.max(1, Math.min(10000, Math.floor(Number(page) || 1)));

  const safeLimit = Math.min(
    maximumLimit,
    Math.max(1, Math.floor(Number(limit) || 20)),
  );

  return {
    page: safePage,
    limit: safeLimit,
    skip: (safePage - 1) * safeLimit,
  };
}

/* =========================================================
   INPUT VALIDATION
========================================================= */

const validateReviewInput = ({ reviewType, rating, title, comment }) => {
  const parsedRating = Number(rating);

  if (
    !["number", "string"].includes(typeof rating) ||
    !Number.isFinite(parsedRating) ||
    parsedRating < 1 ||
    parsedRating > 5
  ) {
    return {
      ok: false,
      message: "Rating must be a number between 1 and 5.",
    };
  }

  if (reviewType === "ebook" && !Number.isInteger(parsedRating)) {
    return {
      ok: false,
      message: "EBook ratings must be whole numbers from 1 to 5.",
    };
  }

  if (
    (title != null && typeof title !== "string") ||
    (comment != null && typeof comment !== "string")
  ) {
    return {
      ok: false,
      message: "Invalid review text.",
    };
  }

  const cleanTitle = normalizeText(title || "");

  const cleanComment = normalizeText(comment || "");

  if (cleanTitle.length > 80) {
    return {
      ok: false,
      message: "Title is too long. Maximum is 80 characters.",
    };
  }

  const ratingOnly = reviewType === "ebook" && cleanComment.length === 0;

  if (!ratingOnly && (cleanComment.length < 10 || cleanComment.length > 1000)) {
    return {
      ok: false,
      message: "Comment must be between 10 and 1000 characters.",
    };
  }

  const blockedPattern =
    /(https?:\/\/|www\.|<script|<\/script|javascript:|onerror=|onload=)/i;

  if (blockedPattern.test(cleanTitle) || blockedPattern.test(cleanComment)) {
    return {
      ok: false,
      message: "Links or unsafe content are not allowed in reviews.",
    };
  }

  return {
    ok: true,
    parsedRating,
    cleanTitle,
    cleanComment,
  };
};

/* =========================================================
   SUBSCRIPTION ACCESS
========================================================= */

const isSubscriptionActive = (sub) => {
  if (!sub) return false;

  const status = String(sub.status || "").toLowerCase();

  if (!["active", "trialing"].includes(status)) {
    return false;
  }

  if (sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < new Date()) {
    return false;
  }

  return true;
};

const userPurchasedProduct = async ({ userId, productId }) => {
  const order = await Order.findOne({
    user: userId,
    paymentStatus: "paid",

    items: {
      $elemMatch: {
        product: productId,
      },
    },
  }).select("_id");

  return Boolean(order);
};

const userHasCourseSubscriptionAccess = async ({ userId, course }) => {
  const requiredLevel = normalizeLevel(
    course.accessLevel || course.level || course.membershipLevel,
  );

  if (!requiredLevel) return false;

  const subscription = await UserSubscription.findOne({
    user: userId,
  }).sort({ createdAt: -1 });

  if (!isSubscriptionActive(subscription)) {
    return false;
  }

  const userLevel = normalizeLevel(
    subscription.accessLevel ||
      subscription.level ||
      subscription.membershipLevel,
  );

  return userLevel === requiredLevel;
};

const userHasMembershipAccess = async ({ userId, membership }) => {
  if (!userId || !membership) {
    return false;
  }

  const requiredLevel = normalizeLevel(
    membership.accessLevel || membership.membershipId || membership.slug,
  );

  if (!requiredLevel) return false;

  const subscription = await UserSubscription.findOne({
    user: userId,
  }).sort({ createdAt: -1 });

  if (!isSubscriptionActive(subscription)) {
    return false;
  }

  const userLevel = normalizeLevel(
    subscription.accessLevel || subscription.membershipId,
  );

  return userLevel === requiredLevel;
};

/* =========================================================
   SHARED RATING STATISTICS

   Existing products, courses and memberships
   retain their stored rating statistics.

   EBook statistics are calculated dynamically.
========================================================= */

const refreshRatingStats = async (review) => {
  const type = review?.reviewType;

  if (!type || !TARGET_MODELS[type]) {
    return;
  }

  const targetId = review[type];

  if (!isValidObjectId(targetId)) {
    return;
  }

  const Model = TARGET_MODELS[type];

  const stats = await Review.aggregate([
    {
      $match: {
        [type]: new mongoose.Types.ObjectId(String(targetId)),

        isApproved: true,
      },
    },

    {
      $group: {
        _id: `$${type}`,

        ratingCount: {
          $sum: 1,
        },

        ratingAverage: {
          $avg: "$rating",
        },
      },
    },
  ]);

  const count = stats[0]?.ratingCount || 0;

  const average = stats[0]?.ratingAverage || 0;

  await Model.findByIdAndUpdate(targetId, {
    ratingAverage: Number(average.toFixed(1)),
    ratingCount: count,
  });
};

/* =========================================================
   REVIEW POPULATION

   Public responses exclude email and role.
========================================================= */

const populateReview = (query, includePrivateUser = false) =>
  query
    .populate("user", includePrivateUser ? "name email role" : "name")
    .populate("course", "title slug")
    .populate("product", "title slug name")
    .populate("membership", "title slug membershipId accessLevel")
    .populate("ebook", "title slug");

/* =========================================================
   CREATE REVIEW
========================================================= */

export const createReview = async (req, res) => {
  try {
    const {
      reviewType = "course",
      courseId,
      productId,
      membershipId,
      ebookId,
      rating,
      title,
      comment,
    } = req.body || {};

    const userId = getUserId(req);

    if (!isValidObjectId(userId)) {
      return fail(res, 401, "Please login to leave a review.");
    }

    const type = String(reviewType || "")
      .trim()
      .toLowerCase();

    if (!REVIEW_TYPES.includes(type)) {
      return fail(res, 400, "Invalid review type.");
    }

    const targets = {
      course: courseId,
      product: productId,
      membership: membershipId,
      ebook: ebookId,
    };

    const targetId = targets[type];

    if (!isValidObjectId(targetId)) {
      return fail(res, 400, `A valid ${type}Id is required.`);
    }

    const validated = validateReviewInput({
      reviewType: type,
      rating,
      title,
      comment,
    });

    if (!validated.ok) {
      return fail(res, 400, validated.message);
    }

    /* =========================
       EBook review eligibility
    ========================= */

    if (type === "ebook") {
      if (isAdmin(req)) {
        return fail(
          res,
          403,
          "Administrators cannot submit eBook ratings or reviews.",
        );
      }

      const ebook = await Ebook.findOne({
        _id: targetId,
        status: "published",
      }).select("_id");

      if (!ebook) {
        return fail(res, 404, "EBook not found.");
      }

      const hasPurchased = await hasEbookPurchase({
        userId,
        ebookId: targetId,
      });

      if (!hasPurchased) {
        return fail(
          res,
          403,
          "You must purchase this eBook before leaving a rating or review.",
        );
      }
    }

    /* =========================
       Product eligibility
    ========================= */

    if (type === "product") {
      const product = await Product.findById(targetId).select("_id title slug");

      if (!product) {
        return fail(res, 404, "Product not found.");
      }

      const hasPurchased = await userPurchasedProduct({
        userId,
        productId: targetId,
      });

      if (!hasPurchased) {
        return fail(
          res,
          403,
          "You must purchase this product before leaving a review.",
        );
      }
    }

    /* =========================
       Membership eligibility
    ========================= */

    if (type === "membership") {
      const membership = await Membership.findById(targetId).select(
        "_id title slug membershipId accessLevel",
      );

      if (!membership) {
        return fail(res, 404, "Membership not found.");
      }

      const hasMembershipAccess = await userHasMembershipAccess({
        userId,
        membership,
      });

      if (!hasMembershipAccess) {
        return fail(
          res,
          403,
          "You must have an active matching membership before leaving a review.",
        );
      }
    }

    /* =========================
       Course eligibility
    ========================= */

    if (type === "course") {
      const course = await Course.findById(targetId).select(
        "_id title slug accessLevel level membershipLevel requiredMembershipLevel isFree price salePrice",
      );

      if (!course) {
        return fail(res, 404, "Course not found.");
      }

      const enrollment = await Enrollment.findOne({
        user: userId,
        course: targetId,
        status: {
          $in: ["active", "completed"],
        },
      }).select(
        "_id progressPercent completedAt status paymentStatus paymentPlan accessType",
      );

      const hasSubscriptionAccess = await userHasCourseSubscriptionAccess({
        userId,
        course,
      });

      const isFreeCourse =
        course.isFree === true ||
        Number(course.price || 0) <= 0 ||
        String(course.accessLevel || "").toLowerCase() === "free" ||
        String(course.requiredMembershipLevel || "").toLowerCase() === "none";

      if (!isFreeCourse && !enrollment && !hasSubscriptionAccess) {
        return fail(
          res,
          403,
          "You must be enrolled in this course or have an active matching subscription to leave a review.",
        );
      }

      if (isFreeCourse) {
        const progressPercent = Number(enrollment?.progressPercent || 0);

        const completedCourse = Boolean(
          enrollment?.completedAt || progressPercent >= 90,
        );

        if (!completedCourse) {
          return fail(
            res,
            403,
            "Finish watching the free course before leaving a verified review.",
          );
        }
      }
    }

    /* =========================
       Prevent duplicate reviews
    ========================= */

    const existing = await Review.exists({
      user: userId,
      reviewType: type,
      [type]: targetId,
    });

    if (existing) {
      return fail(res, 409, `You have already reviewed this ${type}.`);
    }

    /* =========================
       Save review
    ========================= */

    const review = await Review.create({
      user: userId,

      reviewType: type,

      [type]: targetId,

      rating: validated.parsedRating,

      title: validated.cleanTitle,

      comment: validated.cleanComment,

      isApproved: false,
    });

    await refreshRatingStats(review);

    const populatedReview = await populateReview(Review.findById(review._id));

    return res.status(201).json({
      success: true,

      message:
        `${TARGET_LABELS[type]} review submitted successfully. ` +
        "It will appear after admin approval.",

      data: populatedReview,
    });
  } catch (error) {
    return handleError(res, error, "Failed to create review.");
  }
};

/* =========================================================
   PUBLIC REVIEWS
========================================================= */

export const getReviews = async (req, res) => {
  try {
    const {
      courseId,
      productId,
      membershipId,
      ebookId,
      page = 1,
      limit = 20,
    } = req.query;

    const filter = {
      isApproved: true,
    };

    const selectedTargets = Object.entries({
      course: courseId,
      product: productId,
      membership: membershipId,
      ebook: ebookId,
    }).filter(([, value]) => Boolean(value));

    if (selectedTargets.length > 1) {
      return fail(res, 400, "Only one review target may be requested.");
    }

    if (selectedTargets.length === 1) {
      const [type, targetId] = selectedTargets[0];

      if (!isValidObjectId(targetId)) {
        return fail(res, 400, `Invalid ${type}Id.`);
      }

      if (type === "ebook") {
        const ebook = await Ebook.exists({
          _id: targetId,
          status: "published",
        });

        if (!ebook) {
          return fail(res, 404, "EBook not found.");
        }
      }

      filter.reviewType = type;

      filter[type] = new mongoose.Types.ObjectId(String(targetId));
    } else {
      // Preserve the original general review feed.
      // Public eBook reviews use an explicit ebookId.

      filter.reviewType = {
        $ne: "ebook",
      };
    }

    const pagination = getPagination(page, limit, 50);

    const [reviews, totalReviews, stats] = await Promise.all([
      populateReview(
        Review.find(filter)
          .sort({ createdAt: -1 })
          .skip(pagination.skip)
          .limit(pagination.limit),
      ),

      Review.countDocuments(filter),

      Review.aggregate([
        {
          $match: filter,
        },

        {
          $group: {
            _id: null,

            averageRating: {
              $avg: "$rating",
            },

            writtenReviewCount: {
              $sum: {
                $cond: [
                  {
                    $ne: [
                      {
                        $ifNull: ["$comment", ""],
                      },
                      "",
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            fiveStars: {
              $sum: {
                $cond: [{ $eq: ["$rating", 5] }, 1, 0],
              },
            },

            fourStars: {
              $sum: {
                $cond: [{ $eq: ["$rating", 4] }, 1, 0],
              },
            },

            threeStars: {
              $sum: {
                $cond: [{ $eq: ["$rating", 3] }, 1, 0],
              },
            },

            twoStars: {
              $sum: {
                $cond: [{ $eq: ["$rating", 2] }, 1, 0],
              },
            },

            oneStar: {
              $sum: {
                $cond: [{ $eq: ["$rating", 1] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const result = stats[0] || {};

    return res.status(200).json({
      success: true,
      message: "Reviews fetched successfully.",

      data: {
        reviews,

        totalReviews,

        ratingCount: totalReviews,

        writtenReviewCount: result.writtenReviewCount || 0,

        averageRating: Number((result.averageRating || 0).toFixed(2)),

        ratingBreakdown: {
          5: result.fiveStars || 0,
          4: result.fourStars || 0,
          3: result.threeStars || 0,
          2: result.twoStars || 0,
          1: result.oneStar || 0,
        },

        page: pagination.page,

        pages: Math.max(1, Math.ceil(totalReviews / pagination.limit)),
      },
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch reviews.");
  }
};

/* =========================================================
   GET INDIVIDUAL REVIEW
========================================================= */

// Read only the signed-in customer's own review, including pending reviews.
export const getMyEbookReview = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { ebookId } = req.params;

    if (!isValidObjectId(userId)) {
      return fail(res, 401, "Please login to view your review.");
    }

    if (isAdmin(req)) {
      return fail(res, 403, "Customer access required.");
    }

    if (!isValidObjectId(ebookId)) {
      return fail(res, 400, "Invalid ebookId.");
    }

    const review = await Review.findOne({
      user: userId,
      reviewType: "ebook",
      ebook: ebookId,
    }).select("_id rating title comment isApproved createdAt updatedAt").lean();

    return res.status(200).json({ success: true, data: review || null });
  } catch (error) {
    return handleError(res, error, "Failed to fetch your eBook review.");
  }
};

export const getReviewById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return fail(res, 400, "Invalid review id.");
    }

    const admin = isAdmin(req);

    const review = await populateReview(Review.findById(id), admin);

    if (!review) {
      return fail(res, 404, "Review not found.");
    }

    const ownerId = review.user?._id || review.user;

    const userId = getUserId(req);

    const owner = Boolean(
      userId && ownerId && String(ownerId) === String(userId),
    );

    if (!review.isApproved && !admin && !owner) {
      return fail(res, 404, "Review not found.");
    }

    if (review.reviewType === "ebook" && !admin && !owner) {
      const ebook = await Ebook.exists({
        _id: review.ebook?._id || review.ebook,
        status: "published",
      });

      if (!ebook) {
        return fail(res, 404, "Review not found.");
      }
    }

    return res.status(200).json({
      success: true,
      message: "Review fetched successfully.",
      data: review,
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch review.");
  }
};

/* =========================================================
   UPDATE REVIEW
========================================================= */

export const updateReview = async (req, res) => {
  try {
    const { rating, title, comment, isApproved } = req.body || {};

    const userId = getUserId(req);

    const admin = isAdmin(req);

    if (!isValidObjectId(userId)) {
      return fail(res, 401, "Please login to update a review.");
    }

    if (!isValidObjectId(req.params.id)) {
      return fail(res, 400, "Invalid review id.");
    }

    const review = await Review.findById(req.params.id);

    if (!review) {
      return fail(res, 404, "Review not found.");
    }

    const owner = String(review.user) === String(userId);

    if (!owner && !admin) {
      return fail(res, 403, "Not authorized to update this review.");
    }

    if (!admin && typeof isApproved !== "undefined") {
      return fail(res, 403, "Only admin can approve or unapprove reviews.");
    }

    const contentChanged =
      rating !== undefined || title !== undefined || comment !== undefined;

    if (review.reviewType === "ebook") {
      if (admin && contentChanged) {
        return fail(
          res,
          403,
          "Administrators may moderate eBook reviews but cannot change a customer's rating or written review.",
        );
      }

      if (!admin && contentChanged) {
        const hasPurchased = await hasEbookPurchase({
          userId,
          ebookId: review.ebook,
        });

        if (!hasPurchased) {
          return fail(
            res,
            403,
            "An active eBook purchase is required to update this review.",
          );
        }
      }

      if (admin && isApproved === true) {
        const hasPurchased = await hasEbookPurchase({
          userId: review.user,
          ebookId: review.ebook,
        });

        if (!hasPurchased) {
          return fail(
            res,
            403,
            "This reviewer no longer has verified purchase access.",
          );
        }
      }
    }

    if (contentChanged) {
      const validated = validateReviewInput({
        reviewType: review.reviewType,

        rating: rating !== undefined ? rating : review.rating,

        title: title !== undefined ? title : review.title,

        comment: comment !== undefined ? comment : review.comment,
      });

      if (!validated.ok) {
        return fail(res, 400, validated.message);
      }

      review.rating = validated.parsedRating;
      review.title = validated.cleanTitle;
      review.comment = validated.cleanComment;

      if (!admin) {
        review.isApproved = false;
      }
    }

    if (admin && isApproved !== undefined) {
      if (typeof isApproved !== "boolean") {
        return fail(res, 400, "Invalid approval status.");
      }

      review.isApproved = isApproved;
    }

    const updated = await review.save();

    await refreshRatingStats(updated);

    const populated = await populateReview(Review.findById(updated._id), admin);

    return res.status(200).json({
      success: true,

      message: admin
        ? "Review updated successfully."
        : "Review updated successfully. It will appear again after admin approval.",

      data: populated,
    });
  } catch (error) {
    return handleError(res, error, "Failed to update review.");
  }
};

/* =========================================================
   DELETE REVIEW
========================================================= */

export const deleteReview = async (req, res) => {
  try {
    const userId = getUserId(req);

    const admin = isAdmin(req);

    if (!isValidObjectId(userId)) {
      return fail(res, 401, "Please login to delete a review.");
    }

    if (!isValidObjectId(req.params.id)) {
      return fail(res, 400, "Invalid review id.");
    }

    const review = await Review.findById(req.params.id);

    if (!review) {
      return fail(res, 404, "Review not found.");
    }

    const owner = String(review.user) === String(userId);

    if (!owner && !admin) {
      return fail(res, 403, "Not authorized to delete this review.");
    }

    await review.deleteOne();

    await refreshRatingStats(review);

    return res.status(200).json({
      success: true,
      message: "Review deleted successfully.",
    });
  } catch (error) {
    return handleError(res, error, "Failed to delete review.");
  }
};

/* =========================================================
   ADMIN REVIEW MANAGEMENT
========================================================= */

export const getAdminReviews = async (req, res) => {
  try {
    if (!isAdmin(req)) {
      return fail(res, 403, "Administrator access required.");
    }

    const {
      q = "",
      status = "all",
      type = "all",
      page = 1,
      limit = 100,
    } = req.query;

    const filter = {};

    if (status === "approved") {
      filter.isApproved = true;
    }

    if (status === "pending") {
      filter.isApproved = false;
    }

    if (REVIEW_TYPES.includes(type)) {
      filter.reviewType = type;
    }

    const pagination = getPagination(page, limit, 100);

    const search = escapeRegex(normalizeText(q).slice(0, 100));

    if (search) {
      filter.$or = [
        {
          title: {
            $regex: search,
            $options: "i",
          },
        },

        {
          comment: {
            $regex: search,
            $options: "i",
          },
        },

        {
          reviewType: {
            $regex: search,
            $options: "i",
          },
        },
      ];
    }

    const [reviews, total, stats] = await Promise.all([
      populateReview(
        Review.find(filter)
          .sort({ createdAt: -1 })
          .skip(pagination.skip)
          .limit(pagination.limit),

        true,
      ),

      Review.countDocuments(filter),

      Review.aggregate([
        {
          $match: filter,
        },

        {
          $group: {
            _id: null,

            total: {
              $sum: 1,
            },

            approved: {
              $sum: {
                $cond: [
                  {
                    $eq: ["$isApproved", true],
                  },
                  1,
                  0,
                ],
              },
            },

            pending: {
              $sum: {
                $cond: [
                  {
                    $eq: ["$isApproved", false],
                  },
                  1,
                  0,
                ],
              },
            },

            averageRating: {
              $avg: "$rating",
            },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,

      message: "Admin reviews fetched successfully.",

      data: reviews,

      meta: {
        total,

        page: pagination.page,

        pages: Math.max(1, Math.ceil(total / pagination.limit)),

        stats: {
          total: stats[0]?.total || 0,

          approved: stats[0]?.approved || 0,

          pending: stats[0]?.pending || 0,

          averageRating: Number((stats[0]?.averageRating || 0).toFixed(1)),
        },
      },
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch admin reviews.");
  }
};

/* =========================================================
   SHARED MODERATION HANDLER
========================================================= */

async function moderateReview(req, res, approved) {
  try {
    if (!isAdmin(req)) {
      return fail(res, 403, "Administrator access required.");
    }

    if (!isValidObjectId(req.params.id)) {
      return fail(res, 400, "Invalid review id.");
    }

    const review = await Review.findById(req.params.id);

    if (!review) {
      return fail(res, 404, "Review not found.");
    }

    if (approved && review.reviewType === "ebook") {
      const hasPurchased = await hasEbookPurchase({
        userId: review.user,
        ebookId: review.ebook,
      });

      if (!hasPurchased) {
        return fail(
          res,
          403,
          "This reviewer no longer has verified purchase access.",
        );
      }
    }

    review.isApproved = approved;

    await review.save();

    await refreshRatingStats(review);

    const populated = await populateReview(Review.findById(review._id), true);

    return res.status(200).json({
      success: true,

      message: approved
        ? "Review approved successfully."
        : "Review unapproved successfully.",

      data: populated,
    });
  } catch (error) {
    return handleError(
      res,
      error,

      approved ? "Failed to approve review." : "Failed to unapprove review.",
    );
  }
}

export const approveReview = async (req, res) => moderateReview(req, res, true);

export const unapproveReview = async (req, res) =>
  moderateReview(req, res, false);

/* =========================================================
   EXPORTS
========================================================= */

export default {
  createReview,
  getReviews,
  getReviewById,
  updateReview,
  deleteReview,
  getAdminReviews,
  approveReview,
  unapproveReview,
};
