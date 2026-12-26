// controllers/ebookAssetController.js

import mongoose from "mongoose";
import multer from "multer";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";

import Ebook from "../models/EbookModel.js";
import EbookPage from "../models/EbookPageModel.js";
import EbookAsset from "../models/EbookAssetModel.js";

import { isEbookAdmin, getEbookReaderAccess } from "../utils/ebookAccess.js";

/* =========================================================
   CONFIGURATION
========================================================= */

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_INPUT_DIMENSION = 6000;
const MAX_INPUT_PIXELS = 24_000_000;
const MAX_OUTPUT_DIMENSION = 3000;
const MAX_LABEL_LENGTH = 100;

const ALLOWED_KINDS = new Set(["front_cover", "back_cover", "page_image"]);

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const FORMAT_BY_MIME = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};

const ASSET_FIELDS = `
  _id
  ebook
  kind
  label
  mimeType
  width
  height
  sizeBytes
  createdAt
`;

/* =========================================================
   HELPERS
========================================================= */

class AssetError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getUserId(user) {
  return user?._id || user?.id;
}

function isValidId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function getAssetUrl(assetId) {
  return `/api/v1/ebooks/assets/${assetId}`;
}

function disableCache(res) {
  res.set({
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
  });
}

function serializeAsset(asset) {
  return {
    _id: asset._id,
    ebook: asset.ebook,
    kind: asset.kind,
    label: asset.label || "",
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
    sizeBytes: asset.sizeBytes,
    url: getAssetUrl(asset._id),
    createdAt: asset.createdAt,
  };
}

function handleError(res, error) {
  if (error instanceof AssetError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (error?.code === 11000 || error?.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message: "The eBook was updated concurrently. Refresh and try again.",
    });
  }

  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid eBook image data.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Unable to complete the image request.",
  });
}

function requireAdmin(req) {
  if (!isEbookAdmin(req.user)) {
    throw new AssetError(403, "Administrator access is required.");
  }
}

/* =========================================================
   IMAGE SIGNATURE VALIDATION
========================================================= */

function detectImageFormat(buffer) {
  // eslint-disable-next-line no-undef
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG
  // eslint-disable-next-line no-undef
  const pngSignature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  if (buffer.subarray(0, 8).equals(pngSignature)) {
    return "png";
  }

  // WebP
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

/* =========================================================
   SECURE MULTIPART UPLOAD
========================================================= */

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 2,
    fieldSize: 1024,
    fieldNameSize: 50,
    parts: 4,
  },

  fileFilter(_req, file, callback) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(
        new AssetError(400, "Only JPEG, PNG and WebP images are allowed."),
      );
    }

    return callback(null, true);
  },
});

const uploadSingleImage = upload.single("image");

export function uploadEbookImage(req, res, next) {
  disableCache(res);

  try {
    requireAdmin(req);

    if (!isValidId(req.params.id)) {
      throw new AssetError(400, "Invalid eBook ID.");
    }

    if (!req.is("multipart/form-data")) {
      throw new AssetError(415, "A multipart image upload is required.");
    }

    uploadSingleImage(req, res, (error) => {
      if (!error) {
        return next();
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            success: false,
            message: "Image cannot exceed 5 MB.",
          });
        }

        return res.status(400).json({
          success: false,
          message: "Invalid upload. Only one image is allowed.",
        });
      }

      if (error instanceof AssetError) {
        return handleError(res, error);
      }

      return res.status(400).json({
        success: false,
        message: "Invalid image upload.",
      });
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   IMAGE VALIDATION AND OPTIMIZATION
========================================================= */

async function normalizeImage(file) {
  // eslint-disable-next-line no-undef
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AssetError(400, "An image is required.");
  }

  if (file.buffer.length > MAX_FILE_SIZE) {
    throw new AssetError(413, "Image exceeds 5 MB.");
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new AssetError(400, "Unsupported image type.");
  }

  const detectedFormat = detectImageFormat(file.buffer);
  const expectedFormat = FORMAT_BY_MIME[file.mimetype];

  if (!detectedFormat || detectedFormat !== expectedFormat) {
    throw new AssetError(400, "Invalid image signature or file type.");
  }

  try {
    const processor = sharp(file.buffer, {
      failOn: "warning",
      limitInputPixels: MAX_INPUT_PIXELS,
      limitInputChannels: 5,
      sequentialRead: true,
      unlimited: false,
      animated: false,
    });

    const metadata = await processor.metadata();

    if (metadata.format !== expectedFormat) {
      throw new AssetError(400, "The image format could not be verified.");
    }

    if (
      !metadata.width ||
      !metadata.height ||
      metadata.width > MAX_INPUT_DIMENSION ||
      metadata.height > MAX_INPUT_DIMENSION ||
      metadata.width * metadata.height > MAX_INPUT_PIXELS
    ) {
      throw new AssetError(400, "Image dimensions exceed the allowed limits.");
    }

    if (Number(metadata.pages || 1) > 1) {
      throw new AssetError(400, "Animated images are not supported.");
    }

    const { data, info } = await processor
      .autoOrient()
      .resize({
        width: MAX_OUTPUT_DIMENSION,
        height: MAX_OUTPUT_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: 92,
        effort: 4,
        smartSubsample: true,
      })
      .toBuffer({
        resolveWithObject: true,
      });

    if (!data.length || data.length > MAX_FILE_SIZE) {
      throw new AssetError(
        400,
        "The optimized image exceeds the storage limit.",
      );
    }

    return {
      data,
      width: info.width,
      height: info.height,
      mimeType: "image/webp",
      sha256: createHash("sha256").update(data).digest("hex"),
    };
  } catch (error) {
    if (error instanceof AssetError) {
      throw error;
    }

    throw new AssetError(400, "The image is corrupted or cannot be processed.");
  }
}

/* =========================================================
   ADMIN — UPLOAD IMAGE

   Supports:
   - Front cover
   - Back cover
   - Interior page image
========================================================= */

export async function uploadEbookAsset(req, res) {
  disableCache(res);

  try {
    requireAdmin(req);

    const ebookId = req.params.id;
    const userId = getUserId(req.user);

    if (!isValidId(ebookId)) {
      throw new AssetError(400, "Invalid eBook ID.");
    }

    const body = req.body || {};

    const allowedFields = new Set(["kind", "label"]);

    if (Object.keys(body).some((field) => !allowedFields.has(field))) {
      throw new AssetError(400, "Unsupported image upload fields.");
    }

    if (typeof body.kind !== "string" || !ALLOWED_KINDS.has(body.kind)) {
      throw new AssetError(400, "A valid image kind is required.");
    }

    if (body.label !== undefined && typeof body.label !== "string") {
      throw new AssetError(400, "Invalid image label.");
    }

    const kind = body.kind;
    const label = (body.label || "").trim();

    if (label.length > MAX_LABEL_LENGTH) {
      throw new AssetError(
        400,
        `Image label cannot exceed ${MAX_LABEL_LENGTH} characters.`,
      );
    }

    const normalized = await normalizeImage(req.file);

    const result = await Ebook.db.transaction(async (session) => {
      const ebook = await Ebook.findById(ebookId).session(session);

      if (!ebook) {
        throw new AssetError(404, "eBook not found.");
      }

      // Reuse an identical optimized image.
      let asset = await EbookAsset.findOne({
        ebook: ebook._id,
        kind,
        sha256: normalized.sha256,
      })
        .select(ASSET_FIELDS)
        .session(session);

      const reused = Boolean(asset);

      if (!asset) {
        asset = new EbookAsset({
          ebook: ebook._id,
          kind,
          label,
          mimeType: normalized.mimeType,
          width: normalized.width,
          height: normalized.height,
          data: normalized.data,
          createdBy: userId,
        });

        await asset.save({ session });
      }

      const imageUrl = getAssetUrl(asset._id);

      // Automatically assign the appropriate cover.
      if (kind === "front_cover") {
        ebook.coverImage = imageUrl;
      }

      if (kind === "back_cover") {
        ebook.backCoverImage = imageUrl;
      }

      // Coordinate concurrent page and asset changes.
      ebook.markModified("pageCount");
      ebook.updatedBy = userId;

      await ebook.save({ session });

      return {
        reused,
        asset: serializeAsset(asset),
        coverImage: ebook.coverImage,
        backCoverImage: ebook.backCoverImage,
      };
    });

    return res.status(result.reused ? 200 : 201).json({
      success: true,
      message: result.reused
        ? "Existing image reused successfully."
        : "Image uploaded successfully.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   PUBLIC / PURCHASED / ADMIN — GET IMAGE

   Image access is verified before loading binary data.
========================================================= */

export async function getEbookAsset(req, res) {
  disableCache(res);

  try {
    const { assetId } = req.params;

    if (!isValidId(assetId)) {
      throw new AssetError(404, "Image not found.");
    }

    // Do not retrieve image bytes before authorization.
    const metadata = await EbookAsset.findById(assetId)
      .select("_id ebook kind")
      .lean();

    if (!metadata) {
      throw new AssetError(404, "Image not found.");
    }

    const access = await getEbookReaderAccess({
      ebookId: metadata.ebook,
      user: req.user,
    });

    if (!access) {
      throw new AssetError(404, "Image not found.");
    }

    const admin = isEbookAdmin(req.user);
    const imageUrl = getAssetUrl(metadata._id);

    let authorized = admin;

    if (!admin) {
      if (metadata.kind === "front_cover") {
        authorized = access.ebook.coverImage === imageUrl;
      } else if (metadata.kind === "back_cover") {
        authorized = access.ebook.backCoverImage === imageUrl;
      } else if (metadata.kind === "page_image") {
        if (access.availablePageCount > 0) {
          const visiblePage = await EbookPage.exists({
            ebook: metadata.ebook,

            pageNumber: {
              $gte: 1,
              $lte: access.availablePageCount,
            },

            blocks: {
              $elemMatch: {
                type: "image",
                assetId: metadata._id,
              },
            },
          });

          authorized = Boolean(visiblePage);
        }
      }
    }

    if (!authorized) {
      throw new AssetError(404, "Image not found.");
    }

    // Retrieve protected binary data only after authorization.
    const asset = await EbookAsset.findOne({
      _id: metadata._id,
      ebook: metadata.ebook,
      kind: metadata.kind,
    }).select("+data");

    if (!asset || !asset.data || !ALLOWED_MIME_TYPES.has(asset.mimeType)) {
      throw new AssetError(404, "Image not found.");
    }

    const bytes = Buffer.from(asset.data);

    if (bytes.length === 0 || bytes.length > MAX_FILE_SIZE) {
      throw new AssetError(404, "Image not found.");
    }

    const extension = FORMAT_BY_MIME[asset.mimeType];

    res.status(200);

    res.set({
      "Content-Type": asset.mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="ebook-image.${extension}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    });

    return res.end(bytes);
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   ADMIN — LIST IMAGES
========================================================= */

export async function getAdminEbookAssets(req, res) {
  disableCache(res);

  try {
    requireAdmin(req);

    const ebookId = req.params.id;

    if (!isValidId(ebookId)) {
      throw new AssetError(400, "Invalid eBook ID.");
    }

    const ebookExists = await Ebook.exists({
      _id: ebookId,
    });

    if (!ebookExists) {
      throw new AssetError(404, "eBook not found.");
    }

    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      page < 1 ||
      page > 1000 ||
      limit < 1 ||
      limit > 100
    ) {
      throw new AssetError(400, "Invalid pagination parameters.");
    }

    const filter = {
      ebook: ebookId,
    };

    if (req.query.kind !== undefined) {
      if (
        typeof req.query.kind !== "string" ||
        !ALLOWED_KINDS.has(req.query.kind)
      ) {
        throw new AssetError(400, "Invalid image kind filter.");
      }

      filter.kind = req.query.kind;
    }

    const [assets, total] = await Promise.all([
      EbookAsset.find(filter)
        .select(ASSET_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      EbookAsset.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: assets.map(serializeAsset),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   ADMIN — DELETE UNUSED IMAGE
========================================================= */

export async function deleteEbookAsset(req, res) {
  disableCache(res);

  try {
    requireAdmin(req);

    const ebookId = req.params.id;
    const assetId = req.params.assetId;
    const userId = getUserId(req.user);

    if (!isValidId(ebookId) || !isValidId(assetId)) {
      throw new AssetError(400, "Invalid eBook or image ID.");
    }

    await Ebook.db.transaction(async (session) => {
      const ebook = await Ebook.findById(ebookId).session(session);

      if (!ebook) {
        throw new AssetError(404, "eBook not found.");
      }

      const asset = await EbookAsset.findOne({
        _id: assetId,
        ebook: ebook._id,
      })
        .select("_id kind ebook")
        .session(session);

      if (!asset) {
        throw new AssetError(404, "Image not found.");
      }

      const imageUrl = getAssetUrl(asset._id);

      // Protect active book covers.
      if (ebook.coverImage === imageUrl || ebook.backCoverImage === imageUrl) {
        throw new AssetError(
          409,
          "Replace the active book cover before deleting this image.",
        );
      }

      // Protect images referenced by any page.
      const referencedPage = await EbookPage.exists({
        ebook: ebook._id,

        blocks: {
          $elemMatch: {
            type: "image",
            assetId: asset._id,
          },
        },
      }).session(session);

      if (referencedPage) {
        throw new AssetError(409, "This image is being used on an eBook page.");
      }

      // Coordinate this deletion with page changes.
      ebook.markModified("pageCount");
      ebook.updatedBy = userId;

      await ebook.save({ session });

      await EbookAsset.deleteOne(
        {
          _id: asset._id,
          ebook: ebook._id,
        },
        { session },
      );
    });

    return res.status(200).json({
      success: true,
      message: "Image deleted successfully.",
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/* =========================================================
   EXPORTS
========================================================= */

export default {
  uploadEbookImage,
  uploadEbookAsset,
  getEbookAsset,
  getAdminEbookAssets,
  deleteEbookAsset,
};
