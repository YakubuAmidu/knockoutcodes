// controllers/ebookUserController.js

import mongoose from "mongoose";

import EbookUser from "../models/EbookUserModel.js";
import Order from "../models/OrderModel.js";
import { getEbookStatisticsForIds } from "./ebookController.js";

import { isEbookAdmin, getEbookReaderAccess } from "../utils/ebookAccess.js";

/* =========================================================
   CONFIGURATION
========================================================= */

const MAX_BOOKMARKS = 200;
const MAX_UPDATE_ATTEMPTS = 3;
const MAX_LIBRARY_LIMIT = 25;

const LIBRARY_VIEWS = new Set(["purchased", "favorites", "liked"]);

/* =========================================================
   HELPERS
========================================================= */

class EbookUserError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function disableCache(res) {
  res.set({
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
  });
}

function requireUser(req) {
  const userId = req.user?._id || req.user?.id;

  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw new EbookUserError(401, "Please sign in to continue.");
  }

  if (isEbookAdmin(req.user)) {
    throw new EbookUserError(
      403,
      "Administrator accounts cannot perform customer actions.",
    );
  }

  return userId;
}

function requireEbookId(req) {
  const ebookId = req.params.id;

  if (!mongoose.isObjectIdOrHexString(ebookId)) {
    throw new EbookUserError(400, "Invalid eBook ID.");
  }

  return ebookId;
}

function validateFields(body, allowedFields, requiredFields = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new EbookUserError(400, "Invalid request data.");
  }

  const allowed = new Set(allowedFields);
  const supplied = Object.keys(body);

  if (supplied.some((field) => !allowed.has(field))) {
    throw new EbookUserError(400, "Unsupported request fields.");
  }

  for (const field of requiredFields) {
    if (!Object.hasOwn(body, field)) {
      throw new EbookUserError(400, `${field} is required.`);
    }
  }
}

function handleError(res, error) {
  if (error instanceof EbookUserError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (error?.code === 11000 || error?.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message: "Your reading data was updated concurrently. Please try again.",
    });
  }

  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid eBook user data.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Unable to complete the eBook request.",
  });
}

/* =========================================================
   SHARED ACCESS VERIFICATION
========================================================= */

async function requireBookAccess(req, ebookId) {
  const access = await getEbookReaderAccess({
    ebookId,
    user: req.user,
  });

  if (!access) {
    throw new EbookUserError(404, "eBook not found.");
  }

  return access;
}

function validatePageNumber(pageNumber, access, allowFrontCover = false) {
  const minimum = allowFrontCover ? 0 : 1;

  if (!Number.isSafeInteger(pageNumber) || pageNumber < minimum) {
    throw new EbookUserError(400, "Invalid page number.");
  }

  if (pageNumber > access.ebook.pageCount) {
    throw new EbookUserError(400, "Page does not exist.");
  }

  if (pageNumber > access.availablePageCount) {
    throw new EbookUserError(403, "Purchase this eBook to access more pages.");
  }
}

/* =========================================================
   SAFE READING DATA SERIALIZATION

   Never return purchase order references or private
   purchase authorization records.
========================================================= */

function safePage(value, maximum) {
  if (!Number.isSafeInteger(value) || value < 0) {
    return 0;
  }

  return Math.min(value, maximum);
}

function serializeUserState(record, access) {
  const reading = record?.reading;

  const totalPages = Math.max(0, Number(access.ebook.pageCount || 0));

  const availablePages = Math.max(0, Number(access.availablePageCount || 0));

  const lastPage = safePage(reading?.lastPage, availablePages);

  const furthestPage = safePage(reading?.furthestPage, availablePages);

  const bookmarks = Array.isArray(reading?.bookmarks)
    ? reading.bookmarks
        .filter(
          (page) =>
            Number.isSafeInteger(page) && page >= 1 && page <= availablePages,
        )
        .sort((a, b) => a - b)
    : [];

  const progressPercentage =
    totalPages > 0
      ? Math.min(100, Math.round((furthestPage / totalPages) * 100))
      : 0;

  const isCompleted = Boolean(
    access.purchased &&
    totalPages > 0 &&
    furthestPage >= totalPages &&
    reading?.completedAt,
  );

  return {
    ebook: access.ebook._id,

    purchased: Boolean(access.purchased),
    fullAccess: Boolean(access.fullAccess),
    purchaseRequired: Boolean(access.purchaseRequired),
    accessType: access.accessType,

    isLiked: Boolean(record?.isLiked),
    likedAt: record?.likedAt || null,

    isFavorite: Boolean(record?.isFavorite),
    favoritedAt: record?.favoritedAt || null,

    reading: {
      lastPage,
      furthestPage,
      bookmarks,

      totalPages,
      availablePages,
      progressPercentage,

      lastReadAt: reading?.lastReadAt || null,

      isCompleted,

      completedAt: isCompleted ? reading.completedAt : null,
    },
  };
}

/* =========================================================
   CONCURRENCY-SAFE USER RECORD UPDATES

   Uses the model's existing optimistic concurrency.

   Only modifies engagement and reading properties.
   Purchase access is never assigned here.
========================================================= */

async function mutateUserRecord({ userId, ebookId, mutate }) {
  for (let attempt = 0; attempt < MAX_UPDATE_ATTEMPTS; attempt += 1) {
    try {
      let record = await EbookUser.findOne({
        user: userId,
        ebook: ebookId,
      }).select("+reading");

      if (!record) {
        record = new EbookUser({
          user: userId,
          ebook: ebookId,
        });
      }

      const changed = mutate(record);

      if (changed) {
        await record.save();
      }

      return record;
    } catch (error) {
      const retryable = error?.code === 11000 || error?.name === "VersionError";

      if (!retryable || attempt === MAX_UPDATE_ATTEMPTS - 1) {
        throw error;
      }
    }
  }

  throw new EbookUserError(
    409,
    "Unable to update reading data. Please try again.",
  );
}

/* =========================================================
   USER — GET PERSONAL EBOOK STATE

   Includes:
   - Purchase authorization
   - Like status
   - Favorite status
   - Bookmarks
   - Reading progress
========================================================= */

export async function getMyEbookState(req, res) {
  disableCache(res);

  try {
    const userId = requireUser(req);
    const ebookId = requireEbookId(req);

    const access = await requireBookAccess(req, ebookId);

    const [record, likeCount] = await Promise.all([
      EbookUser.findOne({
        user: userId,
        ebook: ebookId,
      })
        .select("+reading")
        .lean(),

      EbookUser.countDocuments({
        ebook: ebookId,
        isLiked: true,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        ...serializeUserState(record, access),
        likeCount,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   USER — UPDATE LIKES AND FAVORITES

   Supports:
   {
     isLiked: true,
     isFavorite: true
   }

   Either field can be updated independently.
========================================================= */

export async function updateEbookEngagement(req, res) {
  disableCache(res);

  try {
    const userId = requireUser(req);
    const ebookId = requireEbookId(req);

    const body = req.body;

    validateFields(body, ["isLiked", "isFavorite"]);

    const hasLike = Object.hasOwn(body, "isLiked");

    const hasFavorite = Object.hasOwn(body, "isFavorite");

    if (!hasLike && !hasFavorite) {
      throw new EbookUserError(
        400,
        "At least one engagement field is required.",
      );
    }

    if (hasLike && typeof body.isLiked !== "boolean") {
      throw new EbookUserError(400, "Like status must be a boolean.");
    }

    if (hasFavorite && typeof body.isFavorite !== "boolean") {
      throw new EbookUserError(400, "Favorite status must be a boolean.");
    }

    const access = await requireBookAccess(req, ebookId);

    const record = await mutateUserRecord({
      userId,
      ebookId,

      mutate(current) {
        let changed = false;
        const now = new Date();

        if (hasLike && current.isLiked !== body.isLiked) {
          current.isLiked = body.isLiked;

          current.likedAt = body.isLiked ? now : null;

          changed = true;
        }

        if (hasFavorite && current.isFavorite !== body.isFavorite) {
          current.isFavorite = body.isFavorite;

          current.favoritedAt = body.isFavorite ? now : null;

          changed = true;
        }

        return changed;
      },
    });

    const likeCount = await EbookUser.countDocuments({
      ebook: ebookId,
      isLiked: true,
    });

    return res.status(200).json({
      success: true,
      message: "Your preferences have been saved.",
      data: {
        ...serializeUserState(record, access),
        likeCount,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   USER — SAVE READING PROGRESS

   Page 0 represents the front cover.

   Preview readers cannot save progress beyond the
   permitted preview pages.
========================================================= */

export async function updateEbookReading(req, res) {
  disableCache(res);

  try {
    const userId = requireUser(req);
    const ebookId = requireEbookId(req);

    validateFields(req.body, ["pageNumber"], ["pageNumber"]);

    const { pageNumber } = req.body;

    if (!Number.isSafeInteger(pageNumber) || pageNumber < 0) {
      throw new EbookUserError(400, "Invalid page number.");
    }

    const access = await requireBookAccess(req, ebookId);

    validatePageNumber(pageNumber, access, true);

    const record = await mutateUserRecord({
      userId,
      ebookId,

      mutate(current) {
        const now = new Date();

        const previousFurthest = Math.max(
          0,
          Number(current.reading.furthestPage || 0),
        );

        const totalPages = Number(access.ebook.pageCount || 0);

        current.reading.lastPage = pageNumber;

        current.reading.furthestPage = Math.max(previousFurthest, pageNumber);

        current.reading.lastReadAt = now;

        // Only verified purchasers can complete a book.
        if (access.purchased && totalPages > 0 && pageNumber === totalPages) {
          if (!current.reading.completedAt || previousFurthest < totalPages) {
            current.reading.completedAt = now;
          }
        }

        return true;
      },
    });

    return res.status(200).json({
      success: true,
      message: "Reading progress saved.",
      data: serializeUserState(record, access),
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   USER — ADD OR REMOVE BOOKMARK

   Uses explicit bookmark status rather than toggling.
   Repeating the same request will not create duplicates.
========================================================= */

export async function updateEbookBookmark(req, res) {
  disableCache(res);

  try {
    const userId = requireUser(req);
    const ebookId = requireEbookId(req);

    validateFields(
      req.body,
      ["pageNumber", "isBookmarked"],
      ["pageNumber", "isBookmarked"],
    );

    const { pageNumber, isBookmarked } = req.body;

    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
      throw new EbookUserError(400, "Invalid bookmark page.");
    }

    if (typeof isBookmarked !== "boolean") {
      throw new EbookUserError(400, "Bookmark status must be a boolean.");
    }

    const access = await requireBookAccess(req, ebookId);

    validatePageNumber(pageNumber, access);

    const record = await mutateUserRecord({
      userId,
      ebookId,

      mutate(current) {
        const bookmarks = new Set(current.reading.bookmarks || []);

        const exists = bookmarks.has(pageNumber);

        if (isBookmarked && !exists) {
          if (bookmarks.size >= MAX_BOOKMARKS) {
            throw new EbookUserError(
              400,
              `You can save up to ${MAX_BOOKMARKS} bookmarks.`,
            );
          }

          bookmarks.add(pageNumber);
        } else if (!isBookmarked && exists) {
          bookmarks.delete(pageNumber);
        } else {
          return false;
        }

        current.reading.bookmarks = Array.from(bookmarks).sort((a, b) => a - b);

        return true;
      },
    });

    return res.status(200).json({
      success: true,

      message: isBookmarked ? "Bookmark saved." : "Bookmark removed.",

      data: serializeUserState(record, access),
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   USER — PERSONAL EBOOK LIBRARY

   One endpoint supports three views:

   purchased
   favorites
   liked

   Uses cursor pagination and re-verifies book access.
========================================================= */

// A receipt is informational only. It never grants reader access and never
// exposes the private purchase record, raw order identifier or Stripe IDs.
function buildLibraryReceipt(order, record, userId) {
  if (
    !order || !record || record.purchase?.status !== "active" ||
    !mongoose.isObjectIdOrHexString(record.purchase.order) ||
    String(order._id) !== String(record.purchase.order) ||
    String(order.user) !== String(userId) || String(record.user) !== String(userId) ||
    order.paymentStatus !== "paid" ||
    !Array.isArray(order.items) || order.items.length !== 1
  ) return null;

  const item = order.items[0];
  if (
    item?.productType !== "ebook" || item.productModel !== "Ebook" ||
    String(item.product) !== String(record.ebook) || item.quantity !== 1
  ) return null;

  const currency = String(order.currency || "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency) || String(item.currency || "").toUpperCase() !== currency) return null;

  const moneyFields = [order.subtotal, order.discount, order.total, item.unitPrice];
  if (!moneyFields.every(value => typeof value === "number" && Number.isFinite(value) && value >= 0)) return null;
  if (
    Math.abs(order.subtotal - item.unitPrice) > 0.005 ||
    Math.abs(order.subtotal - order.discount - order.total) > 0.005
  ) return null;

  return {
    currency,
    unitPrice: item.unitPrice,
    subtotal: order.subtotal,
    discount: order.discount,
    amountPaid: order.total,
    paymentStatus: "paid",
    paymentMethod: ["stripe", "card", "paypal", "cashapp", "other"].includes(order.paymentMethod) ? order.paymentMethod : null,
    orderPlacedAt: order.createdAt || null,
    accessGrantedAt: record.purchase.grantedAt || null,
  };
}

export async function getMyEbooks(req, res) {
  disableCache(res);

  try {
    const userId = requireUser(req);

    const view = req.query.view ?? "purchased";
    const cursor = req.query.cursor;

    if (typeof view !== "string" || !LIBRARY_VIEWS.has(view)) {
      throw new EbookUserError(400, "Invalid library view.");
    }

    const rawLimit = req.query.limit ?? "12";

    if (typeof rawLimit !== "string" || !/^[1-9]\d*$/.test(rawLimit)) {
      throw new EbookUserError(400, "Invalid library limit.");
    }

    const limit = Number(rawLimit);

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > MAX_LIBRARY_LIMIT
    ) {
      throw new EbookUserError(
        400,
        `Library limit must be between 1 and ${MAX_LIBRARY_LIMIT}.`,
      );
    }

    const filter = {
      user: userId,
    };

    if (view === "purchased") {
      filter["purchase.status"] = "active";
    }

    if (view === "favorites") {
      filter.isFavorite = true;
    }

    if (view === "liked") {
      filter.isLiked = true;
    }

    if (cursor !== undefined) {
      if (
        typeof cursor !== "string" ||
        !mongoose.isObjectIdOrHexString(cursor)
      ) {
        throw new EbookUserError(400, "Invalid library cursor.");
      }

      filter._id = {
        $lt: new mongoose.Types.ObjectId(cursor),
      };
    }

    // Bound the number of records processed per request.
    const scanLimit = limit * 2;

    const records = await EbookUser.find(filter)
      .select("+reading +purchase")
      .sort({ _id: -1 })
      .limit(scanLimit + 1)
      .lean();

    const books = [];
    const receiptRecords = new Map();

    let inspected = 0;
    let lastInspectedId = null;

    for (const record of records.slice(0, scanLimit)) {
      inspected += 1;

      lastInspectedId = record._id;

      // Verify current authorization rather than trusting
      // the saved purchase status alone.
      const access = await getEbookReaderAccess({
        ebookId: record.ebook,
        user: req.user,
      });

      if (!access) {
        continue;
      }

      if (view === "purchased" && !access.purchased) {
        continue;
      }

      books.push({
        ...serializeUserState(record, access),
        ebook: access.ebook,
      });

      // Only verified purchased entries from this authenticated user's records
      // are eligible for the batched, owner-scoped receipt lookup.
      if (
        access.purchased &&
        record.purchase?.status === "active" &&
        mongoose.isObjectIdOrHexString(record.purchase.order) &&
        String(record.user) === String(userId) &&
        String(record.ebook) === String(access.ebook._id)
      ) {
        receiptRecords.set(String(access.ebook._id), record);
      }

      if (books.length >= limit) {
        break;
      }
    }

    const orderIds = [...new Set([...receiptRecords.values()].map(record => String(record.purchase.order)))];
    const receiptsById = new Map();
    if (orderIds.length) {
      const paidOrders = await Order.find({
        _id: { $in: orderIds },
        user: userId,
        paymentStatus: "paid",
      })
        .select("_id user items subtotal discount total currency paymentStatus paymentMethod createdAt")
        .lean();

      for (const order of paidOrders) {
        receiptsById.set(String(order._id), order);
      }
    }

    // Reuse the storefront's approved rating, review, reader and like counts.
    // Authorization above still decides which titles this customer may see.
    const statistics = await getEbookStatisticsForIds(books.map(entry => entry.ebook._id));

    const hasMore = inspected < records.length;

    const nextCursor =
      hasMore && lastInspectedId ? String(lastInspectedId) : null;

    return res.status(200).json({
      success: true,
      view,
      data: books.map(entry => {
        const ebookId = String(entry.ebook._id);
        const record = receiptRecords.get(ebookId);
        const receipt = record
          ? buildLibraryReceipt(receiptsById.get(String(record.purchase.order)), record, userId)
          : null;
        return {
          ...entry,
          ebook: { ...entry.ebook, ...statistics.get(ebookId) },
          // Safe financial summary only; no purchase authorization record.
          purchaseReceipt: receipt,
        };
      }),

      pagination: {
        limit,
        hasMore,
        nextCursor,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   EXPORTS
========================================================= */

export default {
  getMyEbookState,
  updateEbookEngagement,
  updateEbookReading,
  updateEbookBookmark,
  getMyEbooks,
};
