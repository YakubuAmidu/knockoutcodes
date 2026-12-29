import axios from "axios";
import { apiBase } from "../../../utils/apiBase.js";
import { testimonialDisplayImage, testimonialRating } from "../../../utils/testimonialPolicy.js";
import {
  TESTIMONIAL_FETCH_START,
  TESTIMONIAL_FETCH_SUCCESS,
  TESTIMONIAL_FETCH_FAIL,
  TESTIMONIAL_CLEAR_ERROR,
} from "./testimonialActionTypes";

let sequence = 0;

export const fetchTestimonials = (page = 1, signal) => async (dispatch) => {
  const requestId = ++sequence;
  dispatch({ type: TESTIMONIAL_FETCH_START, requestId, page });
  try {
    // Public endpoint; deliberately do not use authenticated interceptors.
    const { data } = await axios.get(`${apiBase.replace(/\/$/, "")}/testimonials`, {
      params: { page, limit: 6 }, timeout: 15000, signal, withCredentials: false,
    });
    if (data?.success !== true || !Array.isArray(data.testimonials) ||
        !Number.isSafeInteger(data.total) || data.total < 0 ||
        !Number.isSafeInteger(data.pages) || data.pages < 1 ||
        data.page !== page) {
      throw new Error("Unexpected testimonial response.");
    }
    const seen = new Set();
    const items = data.testimonials.filter((t) => {
      if (!t || t.approved !== true || typeof t._id !== "string" ||
          seen.has(t._id) || !testimonialRating(t.rating) ||
          typeof t.message !== "string" || !t.message.trim()) return false;
      seen.add(t._id);
      return true;
    }).map((t) => ({
      id: t._id,
      name: typeof t.name === "string" && t.name.trim() ? t.name.trim() : "KnockoutCodes member",
      message: t.message.trim(),
      rating: t.rating,
      imageUrl: testimonialDisplayImage(t.imageUrl, t._id),
      createdAt: typeof t.createdAt === "string" ? t.createdAt : null,
    }));
    if (signal?.aborted) return;
    dispatch({ type: TESTIMONIAL_FETCH_SUCCESS, requestId,
      payload: { testimonials: items, total: data.total, pages: data.pages, page } });
  } catch {
    if (signal?.aborted) return;
    dispatch({ type: TESTIMONIAL_FETCH_FAIL, requestId,
      payload: "Unable to load testimonials right now. Please try again." });
  }
};

export const clearTestimonialError = () => ({ type: TESTIMONIAL_CLEAR_ERROR });
