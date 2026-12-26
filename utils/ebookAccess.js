// utils/ebookAccess.js

import mongoose from "mongoose";

import Ebook from "../models/EbookModel.js";
import EbookUser from "../models/EbookUserModel.js";
import Order from "../models/OrderModel.js";

/* =========================================================
   ADMIN ACCESS
========================================================= */

export function isEbookAdmin(user) {
  const userId = user?._id || user?.id;

  if (!mongoose.isObjectIdOrHexString(userId)) {
    return false;
  }

  const role = String(user?.role || "")
    .trim()
    .toLowerCase();

  return ["admin", "superadmin"].includes(role);
}

/* =========================================================
   VERIFIED PURCHASE ACCESS
========================================================= */

export async function hasEbookPurchase({ userId, ebookId }) {
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(ebookId)
  ) {
    return false;
  }

  const entitlement = await EbookUser.findOne({
    user: userId,
    ebook: ebookId,
    "purchase.status": "active",
  })
    .select("+purchase")
    .lean();

  if (!entitlement?.purchase?.order) {
    return false;
  }

  const verifiedOrder = await Order.exists({
    _id: entitlement.purchase.order,

    user: userId,

    paymentStatus: "paid",

    paymentMethod: "stripe",

    stripeSessionId: {
      $type: "string",
      $ne: "",
    },

    status: {
      $nin: ["cancelled", "refunded", "on_hold"],
    },

    items: {
      $elemMatch: {
        product: ebookId,
        productType: "ebook",
        productModel: "Ebook",
      },
    },
  });

  return Boolean(verifiedOrder);
}

/* =========================================================
   SHARED READER AUTHORIZATION
========================================================= */

export async function getEbookReaderAccess({ ebookId, user }) {
  if (!mongoose.isObjectIdOrHexString(ebookId)) {
    return null;
  }

  const ebook = await Ebook.findById(ebookId)
    .select(
      [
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
        "isFeatured",
        "publishedAt",
        "coverImage",
        "backCoverImage",
        "status",
        "priceInCents",
        "currency",
        "pageCount",
        "previewPageCount",
      ].join(" "),
    )
    .lean();

  if (!ebook) {
    return null;
  }

  const admin = isEbookAdmin(user);

  const userId = user?._id || user?.id;

  let purchased = false;

  if (
    !admin &&
    mongoose.isObjectIdOrHexString(userId) &&
    ["published", "archived"].includes(ebook.status)
  ) {
    purchased = await hasEbookPurchase({
      userId,

      ebookId: ebook._id,
    });
  }

  /* Only administrators can preview drafts. */

  if (ebook.status === "draft" && !admin) {
    return null;
  }

  /* Archived books remain available to purchasers. */

  if (ebook.status === "archived" && !admin && !purchased) {
    return null;
  }

  const fullAccess = admin || purchased;

  const pageCount = Math.max(0, Number(ebook.pageCount || 0));

  const availablePageCount = fullAccess
    ? pageCount
    : Math.min(
        pageCount,

        Number(ebook.previewPageCount || 0),
      );

  return {
    ebook,

    accessType: admin ? "admin" : purchased ? "purchased" : "preview",

    fullAccess,

    purchased,

    availablePageCount,

    purchaseRequired: !fullAccess,
  };
}
