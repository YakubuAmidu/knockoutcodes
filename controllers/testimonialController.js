import mongoose from "mongoose";
import Testimonial from "../models/Testimonial.js";
import { testimonialImage, testimonialRating, testimonialImagePath } from "../utils/testimonialPolicy.js";
import { normalizeTestimonialImage } from "../utils/testimonialImageProcessing.js";

const userPublicFields =
  "name fullName username firstName lastName email image avatar profileImage displayName";

function cleanText(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function hasSpam(value) {
  return (value.match(/https?:\/\/|www\./gi)?.length || 0) >= 2 ||
    /([a-zA-Z0-9!?.])\1{9,}/.test(value);
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function validateFields(body, partial = false, multipart = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid testimonial request." };
  }
  const payload = {};
  if (!partial || Object.hasOwn(body, "name")) {
    const name = cleanText(body.name);
    if (typeof body.name !== "string" || body.name.length > 80 ||
        name.length < 2 || hasSpam(name) || /https?:\/\/|www\./i.test(name)) {
      return { error: "Enter a display name of 2 to 80 characters without links." };
    }
    payload.name = name;
  }
  if (!partial || Object.hasOwn(body, "message")) {
    const message = cleanText(body.message);
    if (typeof body.message !== "string" || body.message.length > 1200 ||
        message.length < 3 || hasSpam(message)) {
      return { error: "Enter a meaningful testimonial of 3 to 1200 characters without spam." };
    }
    payload.message = message;
  }
  if (!partial || Object.hasOwn(body, "rating")) {
    const rating = multipart && typeof body.rating === "string" && /^[1-5]$/.test(body.rating)
      ? Number(body.rating) : body.rating;
    if (!testimonialRating(rating)) {
      return { error: "Rating must be a whole number from 1 to 5." };
    }
    payload.rating = rating;
  }
  if (Object.hasOwn(body, "imageUrl")) {
    if (!partial && body.imageUrl !== "") return { error: "Upload an image file instead of entering an image link." };
    if (typeof body.imageUrl !== "string" || body.imageUrl.length > 500 ||
        (body.imageUrl.trim() && !testimonialImage(body.imageUrl))) {
      return { error: "Invalid existing testimonial image." };
    }
    payload.imageUrl = testimonialImage(body.imageUrl);
  }
  return { payload };
}

function publicTestimonial(row) {
  return {
    _id: String(row._id),
    name: cleanText(row.name) || "KnockoutCodes member",
    message: cleanText(row.message),
    rating: row.rating,
    imageUrl: row.hasUploadedImage === true ? testimonialImagePath(String(row._id)) : testimonialImage(row.imageUrl),
    approved: row.approved === true,
    createdAt: row.createdAt,
  };
}

// Broadcast only an opaque cache-invalidation event after a successful write.
function notifyTestimonialChange(req) {
  try {
    req.app?.get("io")?.emit("testimonials:changed");
  } catch {
    // A disconnected or unavailable socket must not turn a saved write into an error.
  }
}

function badRequest(res, message) {
  return res.status(400).json({ success: false, message });
}

export async function createTestimonial(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId || !isValidObjectId(userId)) {
      return res.status(401).json({ success: false, message: "Not authorized." });
    }
    if (req.body?.website !== undefined &&
        (typeof req.body.website !== "string" || req.body.website.trim())) {
      return badRequest(res, "Invalid request.");
    }
    const { payload, error } = validateFields(req.body, false, Boolean(req.is?.("multipart/form-data")));
    if (error) return badRequest(res, error);
    // The existing unique user index also blocks concurrent duplicate submissions.
    const exists = await Testimonial.findOne({ user: userId }).select("_id");
    if (exists) return res.status(409).json({
      success: false, message: "You already submitted a testimonial. Only one is allowed per account.",
    });
    const imageData = req.file ? await normalizeTestimonialImage(req.file) : null;
    const created = await Testimonial.create({
      ...payload, user: userId, approved: false, imageUrl: "",
      ...(imageData ? { imageData, hasUploadedImage: true } : {}),
    });
    notifyTestimonialChange(req);
    return res.status(201).json({ success: true, testimonial: { ...publicTestimonial(created), imageUrl: "" } });
  } catch (err) {
    if (err?.testimonialImageError) return badRequest(res, err.message);
    if (err?.code === 11000) return res.status(409).json({
      success: false, message: "You already submitted a testimonial. Only one is allowed per account.",
    });
    if (err?.name === "ValidationError") return badRequest(res, "Check your testimonial fields and try again.");
    return res.status(500).json({ success: false, message: "Failed to create testimonial." });
  }
}

export async function getTestimonial(req, res) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid testimonial id.",
      });
    }

    const testimonial = await Testimonial.findById(id)
      .populate("user", userPublicFields)
      .lean();

    if (!testimonial) {
      return res.status(404).json({
        success: false,
        message: "Testimonial not found.",
      });
    }

    return res.status(200).json({
      success: true,
      testimonial,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch testimonial",
    });
  }
}

export async function getAllTestimonials(req, res) {
  try {
    const pageInput = req.query.page ?? "1";
    const limitInput = req.query.limit ?? "20";
    if (typeof pageInput !== "string" || typeof limitInput !== "string" ||
        !/^[1-9]\d{0,4}$/.test(pageInput) || !/^[1-9]\d{0,2}$/.test(limitInput)) {
      return badRequest(res, "Invalid pagination.");
    }
    const page = Number(pageInput);
    const limit = Number(limitInput);
    if (page > 10000 || limit > 50) return badRequest(res, "Pagination exceeds allowed limits.");

    const filter = { approved: true };
    const [total, rows] = await Promise.all([
      Testimonial.countDocuments(filter),
      Testimonial.find(filter)
        .select("_id imageUrl hasUploadedImage message rating name approved createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    // Never populate the public response with private user data or email addresses.
    const testimonials = rows.map(publicTestimonial);
    return res.status(200).json({
      success: true, testimonials, results: testimonials.length,
      total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to fetch testimonials." });
  }
}

export async function updateTestimonial(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return badRequest(res, "Invalid testimonial id.");
    const { payload, error } = validateFields(req.body, true, Boolean(req.is?.("multipart/form-data")));
    if (error) return badRequest(res, error);
    const removal = req.body.removeImage;
    if (removal !== undefined && removal !== true && removal !== false && removal !== "true" && removal !== "false") {
      return badRequest(res, "Invalid image removal request.");
    }
    const remove = removal === true || removal === "true";
    if (req.file && remove) return badRequest(res, "Choose either a replacement image or removal.");
    if (req.file) {
      payload.imageData = await normalizeTestimonialImage(req.file);
      payload.hasUploadedImage = true;
      payload.imageUrl = "";
    } else if (remove) {
      payload.imageData = null;
      payload.hasUploadedImage = false;
      payload.imageUrl = "";
    } else if (Object.hasOwn(payload, "imageUrl") && payload.imageUrl) {
      // Compatibility for administrators using the previous link-editing client.
      // Never allow a legacy link to silently supersede a stored uploaded image.
      const existing = await Testimonial.findById(id).select("hasUploadedImage").lean();
      if (existing?.hasUploadedImage) delete payload.imageUrl;
    }
    if (!Object.keys(payload).length) return badRequest(res, "No valid testimonial changes provided.");
    const testimonial = await Testimonial.findByIdAndUpdate(id, payload, {
      returnDocument: "after", runValidators: true,
    }).populate("user", userPublicFields).lean();
    if (!testimonial) return res.status(404).json({ success: false, message: "Testimonial not found." });
    delete testimonial.imageData;
    notifyTestimonialChange(req);
    return res.status(200).json({ success: true, testimonial });
  } catch (err) {
    if (err?.testimonialImageError) return badRequest(res, err.message);
    if (err?.name === "ValidationError") return badRequest(res, "Check your testimonial fields and try again.");
    return res.status(500).json({ success: false, message: "Failed to update testimonial." });
  }
}

export async function deleteTestimonial(req, res) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid testimonial id.",
      });
    }

    const deleted = await Testimonial.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Testimonial not found.",
      });
    }

    notifyTestimonialChange(req);
    return res.status(200).json({
      success: true,
      ok: true,
      deletedId: id,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to delete testimonial",
    });
  }
}

export async function getAllTestimonialsAdmin(req, res) {
  try {
    const testimonials = await Testimonial.find({})
      .populate("user", userPublicFields)
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      testimonials,
      results: testimonials.length,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin testimonials",
    });
  }
}

export async function approveTestimonial(req, res) {
  try {
    const { id } = req.params;
    const { approved } = req.body || {};

    if (typeof approved !== "boolean") {
      return badRequest(res, "Approved must be a boolean.");
    }

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid testimonial id.",
      });
    }

    const testimonial = await Testimonial.findByIdAndUpdate(
      id,
      { approved },
      { returnDocument: "after", runValidators: true },
    )
      .populate("user", userPublicFields)
      .lean();

    if (!testimonial) {
      return res.status(404).json({
        success: false,
        message: "Testimonial not found.",
      });
    }

    notifyTestimonialChange(req);
    return res.status(200).json({
      success: true,
      testimonial,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to approve testimonial",
    });
  }
}

async function serveTestimonialImage(req, res, admin) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(404).end();
    // Approval and image existence are checked atomically in the database query.
    const filter = { _id: id, hasUploadedImage: true, ...(admin ? {} : { approved: true }) };
    const row = await Testimonial.findOne(filter).select("+imageData");
    if (!row?.imageData || !Buffer.isBuffer(row.imageData) || row.imageData.length === 0) {
      return res.status(404).end();
    }
    return res.set({
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Netlify-CDN-Cache-Control": "no-store",
      "Content-Disposition": "inline; filename=\"testimonial.jpg\"",
    }).send(Buffer.from(row.imageData));
  } catch {
    return res.status(500).end();
  }
}

export const getPublicTestimonialImage = (req, res) => serveTestimonialImage(req, res, false);
export const getAdminTestimonialImage = (req, res) => serveTestimonialImage(req, res, true);

// Member-only actions. The existing public and administrative handlers remain unchanged.
const memberProjection = "_id name message rating approved hasUploadedImage imageUrl createdAt updatedAt";
const memberFields = new Set(["name", "message", "rating", "website", "removeImage", "expectedUpdatedAt"]);

function memberIdentity(req) {
  const id = String(req.user?._id || req.user?.id || "");
  return req.user?.role === "user" && /^[a-f0-9]{24}$/i.test(id) ? id : null;
}

function privateResponse(res) {
  res.set({ "Cache-Control": "private, no-store", "Netlify-CDN-Cache-Control": "no-store" });
}

function memberView(row) {
  if (!row) return null;
  return {
    _id: String(row._id),
    name: cleanText(row.name) || "KnockoutCodes member",
    message: cleanText(row.message),
    rating: row.rating,
    approved: row.approved === true,
    hasUploadedImage: row.hasUploadedImage === true,
    legacyImage: row.hasUploadedImage === true ? "" : testimonialImage(row.imageUrl),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function expectedVersion(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value ? date : null;
}

export function testimonialMemberOnly(req, res, next) {
  privateResponse(res);
  if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
  if (!memberIdentity(req)) return res.status(403).json({ success: false, message: "A regular member account is required." });
  return next();
}

export async function getMyTestimonial(req, res) {
  privateResponse(res);
  const user = memberIdentity(req);
  if (!user) return res.status(403).json({ success: false, message: "Member access required." });
  try {
    const row = await Testimonial.findOne({ user }).select(memberProjection).lean();
    return res.status(200).json({ success: true, testimonial: memberView(row) });
  } catch {
    return res.status(500).json({ success: false, message: "Could not load your testimonial." });
  }
}

async function memberConflict(res, filter) {
  const exists = await Testimonial.exists(filter);
  return exists
    ? res.status(409).json({ success: false, message: "This testimonial changed. Refresh it before trying again." })
    : res.status(404).json({ success: false, message: "Testimonial not found." });
}

export async function updateMyTestimonial(req, res) {
  privateResponse(res);
  const user = memberIdentity(req);
  if (!user) return res.status(403).json({ success: false, message: "Member access required." });
  const id = req.params.id;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) return badRequest(res, "Invalid testimonial id.");
  const filter = { _id: id, user };
  try {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some((key) => !memberFields.has(key))) {
      return badRequest(res, "Invalid testimonial fields.");
    }
    if (body.website !== undefined && (typeof body.website !== "string" || body.website.trim())) {
      return badRequest(res, "Invalid request.");
    }
    const updatedAt = expectedVersion(body.expectedUpdatedAt);
    if (!updatedAt) return badRequest(res, "Refresh your testimonial before editing.");
    const { payload, error } = validateFields(body, false, Boolean(req.is?.("multipart/form-data")));
    if (error) return badRequest(res, error);
    const removal = body.removeImage;
    if (removal !== undefined && ![true, false, "true", "false"].includes(removal)) {
      return badRequest(res, "Invalid image removal request.");
    }
    const remove = removal === true || removal === "true";
    if (req.file && remove) return badRequest(res, "Choose replacement or removal, not both.");
    // Reject non-owners and stale versions before doing expensive image processing.
    const current = await Testimonial.exists({ ...filter, updatedAt });
    if (!current) return await memberConflict(res, filter);
    if (req.file) {
      payload.imageData = await normalizeTestimonialImage(req.file);
      payload.hasUploadedImage = true;
      payload.imageUrl = "";
    } else if (remove) {
      payload.imageData = null;
      payload.hasUploadedImage = false;
      payload.imageUrl = "";
    }
    // The update itself rechecks ownership and version atomically. Members cannot approve records.
    const row = await Testimonial.findOneAndUpdate(
      { ...filter, updatedAt }, { $set: { ...payload, approved: false } },
      { returnDocument: "after", runValidators: true },
    ).select(memberProjection).lean();
    if (!row) return await memberConflict(res, filter);
    notifyTestimonialChange(req);
    return res.status(200).json({ success: true, testimonial: memberView(row) });
  } catch (err) {
    if (err?.testimonialImageError) return badRequest(res, err.message);
    if (err?.name === "ValidationError") return badRequest(res, "Check your testimonial fields.");
    return res.status(500).json({ success: false, message: "Could not update your testimonial." });
  }
}

export async function deleteMyTestimonial(req, res) {
  privateResponse(res);
  const user = memberIdentity(req);
  if (!user) return res.status(403).json({ success: false, message: "Member access required." });
  const id = req.params.id;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) return badRequest(res, "Invalid testimonial id.");
  try {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some((key) => key !== "expectedUpdatedAt")) return badRequest(res, "Invalid delete request.");
    const updatedAt = expectedVersion(body.expectedUpdatedAt);
    if (!updatedAt) return badRequest(res, "Refresh your testimonial before deleting.");
    const filter = { _id: id, user };
    const deleted = await Testimonial.findOneAndDelete({ ...filter, updatedAt }).select("_id").lean();
    if (!deleted) return await memberConflict(res, filter);
    notifyTestimonialChange(req);
    return res.status(200).json({ success: true, deletedId: id });
  } catch {
    return res.status(500).json({ success: false, message: "Could not delete your testimonial." });
  }
}

export async function getMyTestimonialImage(req, res) {
  privateResponse(res);
  const user = memberIdentity(req);
  if (!user) return res.status(403).end();
  const id = req.params.id;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) return res.status(404).end();
  try {
    const row = await Testimonial.findOne({ _id: id, user, hasUploadedImage: true }).select("+imageData");
    if (!row?.imageData || !Buffer.isBuffer(row.imageData) || !row.imageData.length) return res.status(404).end();
    return res.set({
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'inline; filename="testimonial.jpg"',
    }).send(Buffer.from(row.imageData));
  } catch {
    return res.status(500).end();
  }
}
