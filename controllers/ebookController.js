// controllers/ebookController.js

import mongoose from "mongoose";

import Ebook from "../models/EbookModel.js";
import EbookPage from "../models/EbookPageModel.js";
import EbookAsset from "../models/EbookAssetModel.js";
import EbookUser from "../models/EbookUserModel.js";
import Review from "../models/ReviewModel.js";
import Order from "../models/OrderModel.js";
import EbookComment from "../models/EbookCommentModel.js";
import { hasEbookPurchase, isEbookAdmin } from "../utils/ebookAccess.js";

/* =========================================================
   CONSTANTS
========================================================= */

const EBOOK_LEVELS = ["all", "beginner", "intermediate", "advance", "complete"];

const EBOOK_STATUSES = ["draft", "published", "archived"];

const METADATA_FIELDS = [
  "title",
  "slug",
  "subtitle",
  "author",
  "summary",
  "description",
  "category",
  "level",
  "language",
  "tags",
  "highlights",
  "priceInCents",
  "previewPageCount",
  "isFeatured",
];

const STRING_FIELDS = [
  "title",
  "slug",
  "subtitle",
  "author",
  "summary",
  "description",
  "category",
  "level",
  "language",
];

const PUBLIC_PROJECTION = {
  _id: 1,
  title: 1,
  slug: 1,
  subtitle: 1,
  author: 1,
  summary: 1,
  description: 1,
  category: 1,
  level: 1,
  language: 1,
  tags: 1,
  highlights: 1,
  coverImage: 1,
  backCoverImage: 1,
  priceInCents: 1,
  currency: 1,
  pageCount: 1,
  previewPageCount: 1,
  isFeatured: 1,
  publishedAt: 1,
  ratingAverage: 1,
  ratingCount: 1,
  reviewCount: 1,
  readerCount: 1,
  likeCount: 1,
};

const ADMIN_PROJECTION = {
  ...PUBLIC_PROJECTION,

  status: 1,
  createdBy: 1,
  updatedBy: 1,
  createdAt: 1,
  updatedAt: 1,
  archivedAt: 1,
};

/* =========================================================
   ERROR AND AUTHORIZATION HELPERS
========================================================= */

function httpError(statusCode, message) {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
}

function handleError(res, error, fallback) {
  if (error?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "An eBook with this slug already exists.",
    });
  }

  if (error?.name === "VersionError") {
    return res.status(409).json({
      success: false,

      message: "This eBook has changed. Refresh and try again.",
    });
  }

  if (
    error?.name === "ValidationError" ||
    error?.name === "CastError" ||
    error?.name === "StrictModeError"
  ) {
    return res.status(400).json({
      success: false,

      message: "Invalid eBook information. Check the submitted fields.",
    });
  }

  if (
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    return res.status(error.statusCode).json({
      success: false,

      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,

    message: fallback,
  });
}

function requireAdmin(req) {
  const userId = req.user?._id || req.user?.id;

  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw httpError(401, "Authentication required.");
  }

  const role = String(req.user?.role || "")
    .trim()
    .toLowerCase();

  if (!["admin", "superadmin"].includes(role)) {
    throw httpError(403, "Administrator access required.");
  }

  return userId;
}

function requireValidId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw httpError(400, "Invalid eBook ID.");
  }

  return new mongoose.Types.ObjectId(String(id));
}

/* =========================================================
   INPUT NORMALIZATION
========================================================= */

function normalizeLevel(value) {
  const level = String(value || "")
    .trim()
    .toLowerCase();

  return level === "advanced" ? "advance" : level;
}

function generateSlug(value) {
  const slug = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/g, "");

  return slug || `ebook-${new mongoose.Types.ObjectId().toString().slice(-8)}`;
}

/* =========================================================
   METADATA VALIDATION

   Reject unauthorized fields such as:
   - status
   - pageCount
   - createdBy
   - purchase information
   - arbitrary image URLs
========================================================= */

function readMetadata(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Invalid eBook data.");
  }

  for (const key of Object.keys(body)) {
    if (!METADATA_FIELDS.includes(key)) {
      throw httpError(400, "An unsupported eBook field was submitted.");
    }
  }

  const result = {};

  for (const field of STRING_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) {
      continue;
    }

    if (typeof body[field] !== "string") {
      throw httpError(400, `${field} must be text.`);
    }

    result[field] = body[field].trim();
  }

  for (const field of ["tags", "highlights"]) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) {
      continue;
    }

    if (
      !Array.isArray(body[field]) ||
      !body[field].every((value) => typeof value === "string")
    ) {
      throw httpError(400, `${field} must contain text values.`);
    }

    result[field] = [
      ...new Set(body[field].map((value) => value.trim()).filter(Boolean)),
    ];
  }

  if (body.priceInCents !== undefined) {
    if (!Number.isSafeInteger(body.priceInCents) || body.priceInCents < 0) {
      throw httpError(400, "Price must be a non-negative integer in cents.");
    }

    result.priceInCents = body.priceInCents;
  }

  if (body.previewPageCount !== undefined) {
    if (![2, 3].includes(body.previewPageCount)) {
      throw httpError(400, "Free previews must contain two or three pages.");
    }

    result.previewPageCount = body.previewPageCount;
  }

  if (body.isFeatured !== undefined) {
    if (typeof body.isFeatured !== "boolean") {
      throw httpError(400, "Invalid featured status.");
    }

    result.isFeatured = body.isFeatured;
  }

  if (result.level !== undefined) {
    result.level = normalizeLevel(result.level);

    if (!EBOOK_LEVELS.includes(result.level)) {
      throw httpError(400, "Invalid eBook skill level.");
    }
  }

  return result;
}

/* =========================================================
   PAGINATION AND FILTERS
========================================================= */

function getPagination(query) {
  const page = Math.max(
    1,
    Math.min(10000, Math.floor(Number(query.page) || 1)),
  );

  const limit = Math.min(
    50,
    Math.max(1, Math.floor(Number(query.limit) || 12)),
  );

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

function readPriceFilter(value) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw httpError(400, "Invalid price filter.");
  }

  const result = Number(value);

  if (!Number.isSafeInteger(result)) {
    throw httpError(400, "Invalid price filter.");
  }

  return result;
}

function buildFilters(query, admin = false) {
  const filter = admin ? {} : { status: "published" };

  if (admin && query.status && query.status !== "all") {
    if (!EBOOK_STATUSES.includes(query.status)) {
      throw httpError(400, "Invalid publishing status.");
    }

    filter.status = query.status;
  }

  if (query.q !== undefined) {
    if (typeof query.q !== "string") {
      throw httpError(400, "Invalid search query.");
    }

    const search = query.q.trim().slice(0, 100);

    if (search) {
      filter.$text = {
        $search: search,
      };
    }
  }

  if (query.category !== undefined) {
    if (typeof query.category !== "string" || query.category.length > 80) {
      throw httpError(400, "Invalid category.");
    }

    const category = query.category.trim();

    if (category) {
      filter.category = category;
    }
  }

  if (query.level && query.level !== "all") {
    const level = normalizeLevel(query.level);

    if (!EBOOK_LEVELS.includes(level)) {
      throw httpError(400, "Invalid skill level.");
    }

    filter.level = level;
  }

  if (query.featured !== undefined) {
    if (!["true", "false"].includes(query.featured)) {
      throw httpError(400, "Invalid featured filter.");
    }

    filter.isFeatured = query.featured === "true";
  }

  const minPrice = readPriceFilter(query.minPriceCents);

  const maxPrice = readPriceFilter(query.maxPriceCents);

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw httpError(400, "Invalid price range.");
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.priceInCents = {};

    if (minPrice !== undefined) {
      filter.priceInCents.$gte = minPrice;
    }

    if (maxPrice !== undefined) {
      filter.priceInCents.$lte = maxPrice;
    }
  }

  return filter;
}

/* =========================================================
   DYNAMIC EBOOK STATISTICS
========================================================= */

function statisticsStages() {
  return [
    /* Approved ratings and written reviews */

    {
      $lookup: {
        from: Review.collection.name,

        let: {
          bookId: "$_id",
        },

        pipeline: [
          {
            $match: {
              reviewType: "ebook",
              isApproved: true,

              $expr: {
                $eq: ["$ebook", "$$bookId"],
              },
            },
          },

          {
            $group: {
              _id: null,

              ratingAverage: {
                $avg: "$rating",
              },

              ratingCount: {
                $sum: 1,
              },

              reviewCount: {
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
            },
          },
        ],

        as: "reviewStats",
      },
    },

    /* User engagement and active purchasers */

    {
      $lookup: {
        from: EbookUser.collection.name,

        let: {
          bookId: "$_id",
        },

        pipeline: [
          {
            $match: {
              $expr: {
                $eq: ["$ebook", "$$bookId"],
              },
            },
          },

          {
            $group: {
              _id: null,

              readerCount: {
                $sum: {
                  $cond: [
                    {
                      $eq: ["$purchase.status", "active"],
                    },
                    1,
                    0,
                  ],
                },
              },

              likeCount: {
                $sum: {
                  $cond: [
                    {
                      $eq: ["$isLiked", true],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],

        as: "engagementStats",
      },
    },

    /* Flatten calculated statistics */

    {
      $addFields: {
        ratingAverage: {
          $round: [
            {
              $ifNull: [
                {
                  $arrayElemAt: ["$reviewStats.ratingAverage", 0],
                },
                0,
              ],
            },
            1,
          ],
        },

        ratingCount: {
          $ifNull: [
            {
              $arrayElemAt: ["$reviewStats.ratingCount", 0],
            },
            0,
          ],
        },

        reviewCount: {
          $ifNull: [
            {
              $arrayElemAt: ["$reviewStats.reviewCount", 0],
            },
            0,
          ],
        },

        readerCount: {
          $ifNull: [
            {
              $arrayElemAt: ["$engagementStats.readerCount", 0],
            },
            0,
          ],
        },

        likeCount: {
          $ifNull: [
            {
              $arrayElemAt: ["$engagementStats.likeCount", 0],
            },
            0,
          ],
        },
      },
    },
  ];
}

// Fetch only display statistics for IDs already authorized by the library
// controller. No content or personal engagement records are returned here.
export async function getEbookStatisticsForIds(ebookIds) {
  const ids = [...new Set(ebookIds.map(String))]
    .filter(id => mongoose.isObjectIdOrHexString(id))
    .map(id => new mongoose.Types.ObjectId(id));
  if (!ids.length) return new Map();

  const rows = await Ebook.aggregate([
    { $match: { _id: { $in: ids } } },
    ...statisticsStages(),
    { $project: { _id: 1, ratingAverage: 1, ratingCount: 1, reviewCount: 1, readerCount: 1, likeCount: 1 } },
  ]);
  return new Map(rows.map(({ _id, ...statistics }) => [String(_id), statistics]));
}

/* =========================================================
   SORTING
========================================================= */

function buildSort(value, admin = false) {
  switch (value) {
    case "popular":
      return {
        readerCount: -1,
        likeCount: -1,
        _id: -1,
      };

    case "rating":
      return {
        ratingAverage: -1,
        ratingCount: -1,
        _id: -1,
      };

    case "price_asc":
      return {
        priceInCents: 1,
        _id: 1,
      };

    case "price_desc":
      return {
        priceInCents: -1,
        _id: -1,
      };

    case "newest":
      return {
        publishedAt: -1,
        createdAt: -1,
        _id: -1,
      };

    default:
      return admin
        ? {
            updatedAt: -1,
            _id: -1,
          }
        : {
            isFeatured: -1,
            publishedAt: -1,
            _id: -1,
          };
  }
}

/* =========================================================
   SHARED EBOOK LIST
========================================================= */

async function listBooks(query, admin = false) {
  const filter = buildFilters(query, admin);

  const pagination = getPagination(query);

  const projection = admin ? ADMIN_PROJECTION : PUBLIC_PROJECTION;

  const sort = buildSort(query.sort, admin);

  const pipeline = [
    {
      $match: filter,
    },

    ...statisticsStages(),
  ];

  if (query.minRating !== undefined) {
    const rating = Number(query.minRating);

    if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
      throw httpError(400, "Invalid rating filter.");
    }

    pipeline.push({
      $match: {
        ratingAverage: {
          $gte: rating,
        },
      },
    });
  }

  pipeline.push({
    $facet: {
      items: [
        { $sort: sort },

        { $skip: pagination.skip },

        { $limit: pagination.limit },

        { $project: projection },
      ],

      total: [
        {
          $count: "count",
        },
      ],
    },
  });

  const [result] = await Ebook.aggregate(pipeline);

  const total = result?.total?.[0]?.count || 0;

  return {
    data: result?.items || [],

    meta: {
      total,

      page: pagination.page,

      limit: pagination.limit,

      pages: Math.max(1, Math.ceil(total / pagination.limit)),
    },
  };
}

/* =========================================================
   PUBLIC EBOOK CATALOGUE
========================================================= */

async function attachCatalogViewer(books, user) {
  const userId = user?._id || user?.id;
  if (!mongoose.isObjectIdOrHexString(userId) || isEbookAdmin(user) || !books.length) return books;
  // Only read records belonging to this authenticated customer and this bounded catalogue page.
  const records = await EbookUser.find({ user: userId, ebook: { $in: books.map(book => book._id) } })
    .select("ebook isLiked isFavorite +purchase").lean();
  const byBook = new Map(records.map(record => [String(record.ebook), record]));
  return Promise.all(books.map(async book => {
    const record = byBook.get(String(book._id));
    const purchased = record?.purchase?.status === "active"
      ? await hasEbookPurchase({ userId, ebookId: book._id })
      : false;
    return { ...book, viewer: { purchased, isLiked: record?.isLiked === true, isFavorite: record?.isFavorite === true } };
  }));
}

export const getEbooks = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const result = await listBooks(req.query, false);
    const data = await attachCatalogViewer(result.data, req.user);

    return res.status(200).json({
      success: true,
      ...result,
      data,
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch eBooks.");
  }
};

/* =========================================================
   PUBLIC INDIVIDUAL EBOOK
========================================================= */

export const getEbookBySlug = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const slug = String(req.params.slug || "")
      .trim()
      .toLowerCase();

    if (slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw httpError(404, "EBook not found.");
    }

    const [ebook] = await Ebook.aggregate([
      {
        $match: {
          slug,
          status: "published",
        },
      },

      ...statisticsStages(),

      {
        $project: PUBLIC_PROJECTION,
      },
    ]);

    if (!ebook) {
      throw httpError(404, "EBook not found.");
    }

    return res.status(200).json({
      success: true,
      data: ebook,
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch eBook details.");
  }
};

/* =========================================================
   ADMIN: LIST EBOOKS
========================================================= */

export const getAdminEbooks = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    requireAdmin(req);

    const [result, groups] = await Promise.all([
      listBooks(req.query, true),
      Ebook.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);
    const counts = { total: 0, draft: 0, published: 0, archived: 0 };
    for (const group of groups) {
      if (EBOOK_STATUSES.includes(group._id)) {
        counts[group._id] = group.count;
        counts.total += group.count;
      }
    }

    return res.status(200).json({
      success: true,
      ...result,
      counts,
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch admin eBooks.");
  }
};

/* =========================================================
   ADMIN: GET INDIVIDUAL EBOOK
========================================================= */

export const getAdminEbook = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    requireAdmin(req);

    const ebookId = requireValidId(req.params.id);

    const [ebook] = await Ebook.aggregate([
      {
        $match: {
          _id: ebookId,
        },
      },

      ...statisticsStages(),

      {
        $project: ADMIN_PROJECTION,
      },
    ]);

    if (!ebook) {
      throw httpError(404, "EBook not found.");
    }

    return res.status(200).json({
      success: true,
      data: ebook,
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch admin eBook.");
  }
};

/* =========================================================
   ADMIN: CREATE EBOOK

   Every new eBook starts as a draft.
========================================================= */

export const createEbook = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const metadata = readMetadata(req.body);

    if (!metadata.title) {
      throw httpError(400, "Book title is required.");
    }

    metadata.slug = generateSlug(metadata.slug || metadata.title);

    const ebook = await Ebook.create({
      ...metadata,

      status: "draft",

      pageCount: 0,

      createdBy: adminId,

      updatedBy: adminId,
    });

    return res.status(201).json({
      success: true,

      message: "EBook draft created successfully.",

      data: ebook,
    });
  } catch (error) {
    return handleError(res, error, "Failed to create eBook.");
  }
};

/* =========================================================
   ADMIN: UPDATE EBOOK METADATA
========================================================= */

export const updateEbook = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireValidId(req.params.id);

    const metadata = readMetadata(req.body);

    const ebook = await Ebook.findById(ebookId);

    if (!ebook) {
      throw httpError(404, "EBook not found.");
    }

    if (metadata.slug !== undefined) {
      metadata.slug = generateSlug(
        metadata.slug || metadata.title || ebook.title,
      );

      if (
        (ebook.status !== "draft" || ebook.publishedAt) &&
        metadata.slug !== ebook.slug
      ) {
        throw httpError(
          409,

          "The slug of a previously published eBook cannot be changed.",
        );
      }
    }

    ebook.set(metadata);

    ebook.updatedBy = adminId;

    await ebook.save();

    return res.status(200).json({
      success: true,

      message: "EBook updated successfully.",

      data: ebook,
    });
  } catch (error) {
    return handleError(res, error, "Failed to update eBook.");
  }
};

/* =========================================================
   COVER ASSET VERIFICATION
========================================================= */

function parseCoverAssetId(value) {
  const match = String(value || "").match(
    /^\/api\/v1\/ebooks\/assets\/([a-f0-9]{24})$/i,
  );

  return match ? new mongoose.Types.ObjectId(match[1]) : null;
}

async function validateCover(ebook, field, kind, session) {
  const assetId = parseCoverAssetId(ebook[field]);

  if (!assetId) {
    throw httpError(400, `A valid ${kind} image is required.`);
  }

  const asset = await EbookAsset.exists({
    _id: assetId,
    ebook: ebook._id,
    kind,
  }).session(session);

  if (!asset) {
    throw httpError(400, `The ${kind} image is invalid.`);
  }
}

/* =========================================================
   ADMIN: PUBLISH EBOOK
========================================================= */

export const publishEbook = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireValidId(req.params.id);

    const result = await mongoose.connection.transaction(async (session) => {
      const ebook = await Ebook.findById(ebookId).session(session);

      if (!ebook) {
        throw httpError(404, "EBook not found.");
      }

      if (ebook.status === "published") {
        return ebook.toObject();
      }

      /* Verify front and back covers */

      await validateCover(ebook, "coverImage", "front_cover", session);

      await validateCover(ebook, "backCoverImage", "back_cover", session);

      /* Validate actual stored pages */

      const pages = await EbookPage.find({
        ebook: ebook._id,
      })
        .select("pageNumber")
        .sort({ pageNumber: 1 })
        .session(session)
        .lean();

      if (pages.length <= ebook.previewPageCount) {
        throw httpError(
          400,

          "The eBook must contain more pages than its free preview.",
        );
      }

      const correctlyOrdered = pages.every(
        (page, index) => page.pageNumber === index + 1,
      );

      if (!correctlyOrdered) {
        throw httpError(
          400,

          "EBook pages must be numbered consecutively.",
        );
      }

      /* Verify protected illustration ownership */

      const imageReferences = await EbookPage.aggregate([
        {
          $match: {
            ebook: ebook._id,
          },
        },

        {
          $unwind: "$blocks",
        },

        {
          $match: {
            "blocks.type": "image",
          },
        },

        {
          $group: {
            _id: "$blocks.assetId",
          },
        },
      ]).session(session);

      const assetIds = imageReferences.map((asset) => asset._id);

      if (assetIds.some((id) => !mongoose.isObjectIdOrHexString(id))) {
        throw httpError(
          400,

          "One or more eBook illustrations are invalid.",
        );
      }

      if (assetIds.length > 0) {
        const validAssets = await EbookAsset.countDocuments({
          _id: {
            $in: assetIds,
          },

          ebook: ebook._id,

          kind: "page_image",
        }).session(session);

        if (validAssets !== assetIds.length) {
          throw httpError(
            400,

            "One or more illustrations do not belong to this eBook.",
          );
        }
      }

      /* Publish atomically */

      ebook.pageCount = pages.length;

      ebook.status = "published";

      ebook.publishedAt = ebook.publishedAt || new Date();

      ebook.archivedAt = null;

      ebook.updatedBy = adminId;

      await ebook.save({ session });

      return ebook.toObject();
    });

    return res.status(200).json({
      success: true,

      message: "EBook published successfully.",

      data: result,
    });
  } catch (error) {
    return handleError(res, error, "Failed to publish eBook.");
  }
};

/* =========================================================
   ADMIN: ARCHIVE EBOOK

   Archiving removes public sale availability.
   Existing purchased content is not deleted.
========================================================= */

export const archiveEbook = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireValidId(req.params.id);

    const ebook = await Ebook.findById(ebookId);

    if (!ebook) {
      throw httpError(404, "EBook not found.");
    }

    if (ebook.status !== "archived") {
      ebook.status = "archived";

      ebook.archivedAt = new Date();

      ebook.updatedBy = adminId;

      await ebook.save();
    }

    return res.status(200).json({
      success: true,

      message: "EBook archived successfully.",

      data: ebook,
    });
  } catch (error) {
    return handleError(res, error, "Failed to archive eBook.");
  }
};

/* =========================================================
   ADMIN: DELETE NEVER-PUBLISHED DRAFT
   The parent deletion and dependent content cleanup are atomic.
   Never remove a sold/published book or customer/order history.
========================================================= */
export const deleteDraftEbook = async (req, res) => {
  try {
    requireAdmin(req);
    const ebookId = requireValidId(req.params.id);
    await mongoose.connection.transaction(async (session) => {
      const book = await Ebook.findById(ebookId).session(session);
      if (!book) throw httpError(404, "EBook not found.");
      if (book.publishedAt || !["draft", "archived"].includes(book.status)) {
        throw httpError(409, "Previously published eBooks must be archived instead of deleted.");
      }

      // Fail closed if any associated commerce or customer records exist.
      const order = await Order.exists({
        "items.product": ebookId,
      }).session(session);
      const customer = await EbookUser.exists({ ebook: ebookId }).session(session);
      const review = await Review.exists({ ebook: ebookId }).session(session);
      const comment = await EbookComment.exists({ ebook: ebookId }).session(session);
      if (order || customer || review || comment) {
        throw httpError(409, "This eBook has associated records and cannot be permanently deleted. Archive it instead.");
      }

      // Existing page/asset mutations write the parent book in their own
      // transactions, so concurrent changes conflict instead of leaving orphans.
      const deleted = await Ebook.deleteOne({
        _id: ebookId, publishedAt: null, status: { $in: ["draft", "archived"] },
      }, { session });
      if (deleted.deletedCount !== 1) {
        throw httpError(409, "The eBook has changed. Refresh and try again.");
      }
      await EbookPage.deleteMany({ ebook: ebookId }, { session });
      await EbookAsset.deleteMany({ ebook: ebookId }, { session });
    });
    return res.status(200).json({
      success: true,
      message: "Unpublished eBook and its draft content permanently deleted.",
      data: { _id: String(ebookId) },
    });
  } catch (error) {
    return handleError(res, error, "Failed to delete eBook.");
  }
};

/* =========================================================
   EXPORTS
========================================================= */

export default {
  getEbooks,
  getEbookBySlug,
  getAdminEbooks,
  getAdminEbook,
  createEbook,
  updateEbook,
  publishEbook,
  archiveEbook,
  deleteDraftEbook,
};
