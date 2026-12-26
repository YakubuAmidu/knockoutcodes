// controllers/ebookPageController.js

import mongoose from "mongoose";
import { createHash } from "node:crypto";

import Ebook from "../models/EbookModel.js";
import EbookPage from "../models/EbookPageModel.js";
import EbookAsset from "../models/EbookAssetModel.js";

import { isEbookAdmin, getEbookReaderAccess } from "../utils/ebookAccess.js";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_PAGES = 1000;
const MAX_BLOCKS = 40;

// The paid manuscript is loaded by an authenticated admin from a separate
// private file. Only this content fingerprint is retained in source control.
const BEGINNER_EDITION_ID = "6b2cf0ab0ecef0ba2ec894d1";
const BEGINNER_EDITION_TITLE = "How To Become A Boxer – For Beginners";
const BEGINNER_EDITION_SHA256 = "776da2af88e0470bb762b48aaa28cf772c88e27475f93df4487cfa9c9cc25563";
const BEGINNER_EDITION_PAGE_COUNT = 24;

const PAGE_FIELDS = ["title", "layout", "blocks"];

const BLOCK_FIELDS = [
  "type",
  "text",
  "headingLevel",
  "alignment",
  "listStyle",
  "items",
  "assetId",
  "alt",
  "caption",
  "imageSize",
];

const BLOCK_TYPES = [
  "heading",
  "paragraph",
  "quote",
  "list",
  "image",
  "divider",
];

const PAGE_LAYOUTS = ["standard", "chapter", "illustration", "blank"];

/* =========================================================
   SECURITY AND ERROR HELPERS
========================================================= */

function httpError(statusCode, message) {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
}

function handleError(res, error, fallback) {
  if (error?.code === 11000 || error?.name === "VersionError") {
    return res.status(409).json({
      success: false,

      message: "Book pages changed. Refresh and try again.",
    });
  }

  if (
    error?.name === "ValidationError" ||
    error?.name === "CastError" ||
    error?.name === "StrictModeError"
  ) {
    return res.status(400).json({
      success: false,

      message: "Invalid page content or page information.",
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

  if (!isEbookAdmin(req.user)) {
    throw httpError(403, "Administrator access required.");
  }

  return userId;
}

function requireObjectId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw httpError(400, "Invalid eBook or page ID.");
  }

  return new mongoose.Types.ObjectId(String(id));
}

function requirePlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw httpError(400, "Invalid page content.");
  }
}

/* =========================================================
   PAGE BLOCK VALIDATION
========================================================= */

function readBlock(block) {
  requirePlainObject(block);

  for (const key of Object.keys(block)) {
    if (!BLOCK_FIELDS.includes(key)) {
      throw httpError(400, "Unsupported page content field.");
    }
  }

  if (!BLOCK_TYPES.includes(block.type)) {
    throw httpError(400, "Invalid content block type.");
  }

  const result = {
    type: block.type,
  };

  const stringFields = [
    "text",
    "alignment",
    "listStyle",
    "alt",
    "caption",
    "imageSize",
  ];

  for (const field of stringFields) {
    if (block[field] === undefined) {
      continue;
    }

    if (typeof block[field] !== "string") {
      throw httpError(400, `${field} must contain text.`);
    }

    result[field] = block[field].trim();
  }

  if (block.headingLevel !== undefined) {
    if (![2, 3, 4].includes(block.headingLevel)) {
      throw httpError(400, "Invalid heading level.");
    }

    result.headingLevel = block.headingLevel;
  }

  if (block.items !== undefined) {
    if (
      !Array.isArray(block.items) ||
      !block.items.every((item) => typeof item === "string")
    ) {
      throw httpError(400, "Invalid list items.");
    }

    result.items = block.items.map((item) => item.trim());
  }

  if (block.assetId !== undefined && block.assetId !== null) {
    result.assetId = requireObjectId(block.assetId);
  }

  return result;
}

/* =========================================================
   PAGE INPUT VALIDATION
========================================================= */

function readPageInput(body) {
  requirePlainObject(body);

  for (const key of Object.keys(body)) {
    if (!PAGE_FIELDS.includes(key)) {
      throw httpError(400, "Unsupported page field.");
    }
  }

  const result = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string") {
      throw httpError(400, "Page title must be text.");
    }

    result.title = body.title.trim();
  }

  if (body.layout !== undefined) {
    if (!PAGE_LAYOUTS.includes(body.layout)) {
      throw httpError(400, "Invalid page layout.");
    }

    result.layout = body.layout;
  }

  if (body.blocks !== undefined) {
    if (!Array.isArray(body.blocks) || body.blocks.length > MAX_BLOCKS) {
      throw httpError(400, "Invalid page content blocks.");
    }

    result.blocks = body.blocks.map(readBlock);
  }

  return result;
}

/* =========================================================
   VERIFY PAGE IMAGE OWNERSHIP
========================================================= */

async function verifyPageAssets(ebookId, blocks, session) {
  const imageBlocks = (blocks || []).filter((block) => block.type === "image");

  if (
    imageBlocks.some((block) => !mongoose.isObjectIdOrHexString(block.assetId))
  ) {
    throw httpError(400, "Every image block requires a valid protected image.");
  }

  const assetIds = [
    ...new Set(imageBlocks.map((block) => String(block.assetId))),
  ];

  if (!assetIds.length) {
    return;
  }

  const validAssetCount = await EbookAsset.countDocuments({
    _id: {
      $in: assetIds,
    },

    ebook: ebookId,

    kind: "page_image",
  }).session(session);

  if (validAssetCount !== assetIds.length) {
    throw httpError(400, "One or more images do not belong to this eBook.");
  }
}

/* =========================================================
   SAFE PAGE RESPONSE
========================================================= */

function serializePage(page) {
  return {
    _id: page._id,

    pageNumber: page.pageNumber,

    title: page.title || "",

    layout: page.layout,

    blocks: page.blocks || [],
  };
}

/* =========================================================
   SHARED PAGE MUTATION HELPERS
========================================================= */

async function findBook(ebookId, session) {
  const ebook = await Ebook.findById(ebookId).session(session);

  if (!ebook) {
    throw httpError(404, "EBook not found.");
  }

  return ebook;
}

async function getOrderedPages(ebookId, session) {
  const pages = await EbookPage.find({
    ebook: ebookId,
  })
    .select("pageNumber")
    .sort({ pageNumber: 1 })
    .session(session)
    .lean();

  if (!pages.every((page, index) => page.pageNumber === index + 1)) {
    throw httpError(
      409,

      "Book pages are not correctly ordered.",
    );
  }

  return pages;
}

async function touchBook(ebook, pageCount, adminId, session) {
  ebook.pageCount = pageCount;

  ebook.updatedBy = adminId;

  // Ensure page changes also write the parent book.
  // This coordinates concurrent edits and publishing.

  ebook.markModified("pageCount");

  await ebook.save({ session });
}

function preventPublishedPageRemoval(ebook) {
  if (ebook.status === "published" || ebook.publishedAt) {
    throw httpError(
      409,

      "Previously published pages cannot be deleted or reordered because existing readers may have saved their reading positions and bookmarks.",
    );
  }
}

/* =========================================================
   READER: GET BOOK ACCESS AND INFORMATION
========================================================= */

export const getEbookReader = async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");

    const ebookId = requireObjectId(req.params.id);

    const access = await getEbookReaderAccess({
      ebookId,

      user: req.user,
    });

    if (!access) {
      throw httpError(404, "EBook not found.");
    }

    return res.status(200).json({
      success: true,

      data: {
        ebook: access.ebook,

        accessType: access.accessType,

        fullAccess: access.fullAccess,

        purchased: access.purchased,

        availablePageCount: access.availablePageCount,

        purchaseRequired: access.purchaseRequired,
      },
    });
  } catch (error) {
    return handleError(res, error, "Failed to open eBook reader.");
  }
};

/* =========================================================
   READER: GET AN AUTHORIZED PAGE
========================================================= */

export const getEbookPage = async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");

    const ebookId = requireObjectId(req.params.id);

    const pageNumber = Number(req.params.pageNumber);

    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
      throw httpError(400, "Invalid page number.");
    }

    const access = await getEbookReaderAccess({
      ebookId,

      user: req.user,
    });

    if (!access) {
      throw httpError(404, "EBook not found.");
    }

    if (pageNumber > access.ebook.pageCount) {
      throw httpError(404, "Page not found.");
    }

    if (pageNumber > access.availablePageCount) {
      return res.status(403).json({
        success: false,

        message: "Purchase this eBook to continue reading.",

        purchaseRequired: true,
      });
    }

    const page = await EbookPage.findOne({
      ebook: ebookId,

      pageNumber,
    })
      .select("+title +blocks")
      .lean();

    if (!page) {
      throw httpError(404, "Page not found.");
    }

    return res.status(200).json({
      success: true,

      data: serializePage(page),
    });
  } catch (error) {
    return handleError(res, error, "Failed to load eBook page.");
  }
};

/* =========================================================
   ADMIN: LIST BOOK PAGES
========================================================= */

export const getAdminEbookPages = async (req, res) => {
  try {
    requireAdmin(req);

    const ebookId = requireObjectId(req.params.id);

    const ebook = await Ebook.exists({
      _id: ebookId,
    });

    if (!ebook) {
      throw httpError(404, "EBook not found.");
    }

    const pages = await EbookPage.find({
      ebook: ebookId,
    })
      .select("pageNumber layout createdAt updatedAt +title")
      .sort({ pageNumber: 1 })
      .lean();

    return res.status(200).json({
      success: true,

      data: pages,
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch eBook pages.");
  }
};

/* =========================================================
   ADMIN: GET PAGE FOR EDITING
========================================================= */

export const getAdminEbookPage = async (req, res) => {
  try {
    requireAdmin(req);

    const ebookId = requireObjectId(req.params.id);

    const pageId = requireObjectId(req.params.pageId);

    const page = await EbookPage.findOne({
      _id: pageId,

      ebook: ebookId,
    })
      .select("+title +blocks")
      .lean();

    if (!page) {
      throw httpError(404, "Page not found.");
    }

    return res.status(200).json({
      success: true,

      data: serializePage(page),
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch eBook page.");
  }
};

/* =========================================================
   ADMIN: CREATE PAGE
========================================================= */

export const createEbookPage = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireObjectId(req.params.id);

    const input = readPageInput(req.body);

    const result = await mongoose.connection.transaction(async (session) => {
      const ebook = await findBook(ebookId, session);

      const pages = await getOrderedPages(ebookId, session);

      if (pages.length >= MAX_PAGES) {
        throw httpError(409, "This eBook has reached its maximum page limit.");
      }

      await verifyPageAssets(ebookId, input.blocks, session);

      const page = new EbookPage({
        ...input,

        ebook: ebookId,

        pageNumber: pages.length + 1,

        createdBy: adminId,

        updatedBy: adminId,
      });

      await page.save({ session });

      await touchBook(ebook, pages.length + 1, adminId, session);

      return serializePage(page);
    });

    return res.status(201).json({
      success: true,

      message: "EBook page created successfully.",

      data: result,
    });
  } catch (error) {
    return handleError(res, error, "Failed to create eBook page.");
  }
};

/* =========================================================
   ADMIN: PREPARE THE EXISTING BEGINNER EDITION
   Never creates a book or publishes it. Import is transactional;
   only the exact, empty, never-published draft may be prepared.
========================================================= */

export const prepareBeginnerEdition = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const adminId = requireAdmin(req);
    const ebookId = requireObjectId(req.params.id);
    if (String(ebookId) !== BEGINNER_EDITION_ID) {
      throw httpError(404, "This preparation pack is not available for that eBook.");
    }
    requirePlainObject(req.body);
    if (Object.keys(req.body).length !== 2 ||
        !Object.hasOwn(req.body, "edition") ||
        req.body.confirm !== "prepare-beginner-edition") {
      throw httpError(400, "Explicit edition preparation confirmation is required.");
    }

    // Only accept the exact, approved content pack, never arbitrary fields
    // or images supplied by a client. The manuscript is not kept in Git.
    const edition = req.body.edition;
    requirePlainObject(edition);
    const serialized = JSON.stringify(edition);
    if (Buffer.byteLength(serialized, "utf8") > 128 * 1024 ||
        createHash("sha256").update(serialized).digest("hex") !== BEGINNER_EDITION_SHA256 ||
        edition.id !== BEGINNER_EDITION_ID ||
        edition.title !== BEGINNER_EDITION_TITLE ||
        !Array.isArray(edition.pages)) {
      throw httpError(400, "Invalid or modified beginner edition file. Use the original private edition JSON.");
    }

    // Reuse the same validated page input and model hooks as Page Studio.
    const inputs = edition.pages.map(readPageInput);
    if (inputs.length !== BEGINNER_EDITION_PAGE_COUNT || inputs.length > MAX_PAGES) {
      throw httpError(409, "The edition page count is invalid.");
    }

    const result = await mongoose.connection.transaction(async (session) => {
      const ebook = await findBook(ebookId, session);
      if (ebook.status !== "draft" ||
          ebook.publishedAt ||
          ebook.title !== BEGINNER_EDITION_TITLE ||
          ebook.level !== "beginner") {
        throw httpError(409, "Only the original never-published beginner draft can be prepared.");
      }
      const pages = await getOrderedPages(ebookId, session);
      if (ebook.pageCount !== 0 || pages.length !== 0) {
        throw httpError(409, "The draft already has pages. Nothing was overwritten.");
      }

      // Preserve title, slug, author, price, currency, covers, level and preview
      // count. Update only the storefront wording for the prepared edition.
      ebook.set(edition.metadata);
      if (!ebook.author?.trim()) ebook.author = "KnockoutCodes";

      // Each save runs the original block/page validation and shares the
      // transaction. A failure or concurrent editor rolls back every write.
      for (const [index, input] of inputs.entries()) {
        await verifyPageAssets(ebookId, input.blocks, session);
        const page = new EbookPage({
          ...input,
          ebook: ebookId,
          pageNumber: index + 1,
          createdBy: adminId,
          updatedBy: adminId,
        });
        await page.save({ session });
      }

      await touchBook(ebook, inputs.length, adminId, session);
      return { ebookId: String(ebookId), pageCount: inputs.length, status: "draft" };
    });

    return res.status(201).json({
      success: true,
      message: "Complete beginner edition prepared. Review the saved draft before publishing.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error, "Unable to prepare the beginner edition.");
  }
};

/* =========================================================
   ADMIN: UPDATE PAGE
========================================================= */

export const updateEbookPage = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireObjectId(req.params.id);

    const pageId = requireObjectId(req.params.pageId);

    const input = readPageInput(req.body);

    if (!Object.keys(input).length) {
      throw httpError(400, "No page changes provided.");
    }

    const result = await mongoose.connection.transaction(async (session) => {
      const ebook = await findBook(ebookId, session);

      const page = await EbookPage.findOne({
        _id: pageId,

        ebook: ebookId,
      })
        .select("+title +blocks")
        .session(session);

      if (!page) {
        throw httpError(404, "Page not found.");
      }

      page.set(input);

      page.updatedBy = adminId;

      await verifyPageAssets(ebookId, page.blocks, session);

      await page.save({ session });

      const pageCount = await EbookPage.countDocuments({
        ebook: ebookId,
      }).session(session);

      await touchBook(ebook, pageCount, adminId, session);

      return serializePage(page);
    });

    return res.status(200).json({
      success: true,

      message: "EBook page updated successfully.",

      data: result,
    });
  } catch (error) {
    return handleError(res, error, "Failed to update eBook page.");
  }
};

/* =========================================================
   ADMIN: DELETE DRAFT PAGE
========================================================= */

export const deleteEbookPage = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireObjectId(req.params.id);

    const pageId = requireObjectId(req.params.pageId);

    await mongoose.connection.transaction(async (session) => {
      const ebook = await findBook(ebookId, session);

      preventPublishedPageRemoval(ebook);

      const pages = await getOrderedPages(ebookId, session);

      const target = pages.find((page) => String(page._id) === String(pageId));

      if (!target) {
        throw httpError(404, "Page not found.");
      }

      await EbookPage.deleteOne(
        {
          _id: pageId,
          ebook: ebookId,
        },
        { session },
      );

      // Shift pages in ascending order to
      // avoid duplicate page-number collisions.

      for (const page of pages) {
        if (page.pageNumber <= target.pageNumber) {
          continue;
        }

        await EbookPage.updateOne(
          {
            _id: page._id,

            ebook: ebookId,
          },

          {
            $set: {
              pageNumber: page.pageNumber - 1,

              updatedBy: adminId,
            },
          },

          {
            session,

            runValidators: true,
          },
        );
      }

      await touchBook(ebook, pages.length - 1, adminId, session);
    });

    return res.status(200).json({
      success: true,

      message: "EBook page deleted successfully.",
    });
  } catch (error) {
    return handleError(res, error, "Failed to delete eBook page.");
  }
};

/* =========================================================
   ADMIN: REORDER DRAFT PAGES
========================================================= */

export const reorderEbookPages = async (req, res) => {
  try {
    const adminId = requireAdmin(req);

    const ebookId = requireObjectId(req.params.id);

    const pageIds = req.body?.pageIds;

    if (
      !Array.isArray(pageIds) ||
      pageIds.length > MAX_PAGES ||
      !pageIds.every((id) => mongoose.isObjectIdOrHexString(id))
    ) {
      throw httpError(400, "Invalid page order.");
    }

    const requestedIds = pageIds.map((id) =>
      new mongoose.Types.ObjectId(String(id)).toString(),
    );

    if (new Set(requestedIds).size !== requestedIds.length) {
      throw httpError(400, "Duplicate page IDs are not allowed.");
    }

    await mongoose.connection.transaction(async (session) => {
      const ebook = await findBook(ebookId, session);

      preventPublishedPageRemoval(ebook);

      const pages = await getOrderedPages(ebookId, session);

      const existingIds = new Set(pages.map((page) => String(page._id)));

      if (
        requestedIds.length !== pages.length ||
        !requestedIds.every((id) => existingIds.has(id))
      ) {
        throw httpError(
          400,

          "The order must contain every page belonging to this eBook.",
        );
      }

      if (pages.length > 0) {
        // Phase 1: move pages to unused
        // temporary page numbers.

        await EbookPage.bulkWrite(
          requestedIds.map((id, index) => ({
            updateOne: {
              filter: {
                _id: new mongoose.Types.ObjectId(id),

                ebook: ebookId,
              },

              update: {
                $set: {
                  pageNumber: pages.length + index + 1,

                  updatedBy: adminId,
                },
              },
            },
          })),

          {
            session,

            ordered: true,
          },
        );

        // Phase 2: apply the final order.

        await EbookPage.bulkWrite(
          requestedIds.map((id, index) => ({
            updateOne: {
              filter: {
                _id: new mongoose.Types.ObjectId(id),

                ebook: ebookId,
              },

              update: {
                $set: {
                  pageNumber: index + 1,

                  updatedBy: adminId,
                },
              },
            },
          })),

          {
            session,

            ordered: true,
          },
        );
      }

      await touchBook(ebook, pages.length, adminId, session);
    });

    return res.status(200).json({
      success: true,

      message: "EBook pages reordered successfully.",
    });
  } catch (error) {
    return handleError(res, error, "Failed to reorder eBook pages.");
  }
};

/* =========================================================
   EXPORTS
========================================================= */

export default {
  getEbookReader,
  getEbookPage,
  getAdminEbookPages,
  getAdminEbookPage,
  createEbookPage,
  prepareBeginnerEdition,
  updateEbookPage,
  deleteEbookPage,
  reorderEbookPages,
};
