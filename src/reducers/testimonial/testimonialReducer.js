import { testimonialInitialState } from "./testimonialInitialState";
import {
  TESTIMONIAL_FETCH_START,
  TESTIMONIAL_FETCH_SUCCESS,
  TESTIMONIAL_FETCH_FAIL,
  TESTIMONIAL_CLEAR_ERROR,
} from "./testimonialActionTypes";

export const testimonialReducer = (state = testimonialInitialState, action) => {
  switch (action.type) {
    case TESTIMONIAL_FETCH_START:
      if (state.loaded && state.page === action.page) {
        return { ...state, requestId: action.requestId, loading: false, refreshing: true, refreshError: null, error: null };
      }
      return { ...testimonialInitialState, requestId: action.requestId };
    case TESTIMONIAL_FETCH_SUCCESS:
      if (state.requestId !== action.requestId) return state;
      return { ...state, ...action.payload, loading: false, loaded: true, refreshing: false, refreshError: null, error: null };
    case TESTIMONIAL_FETCH_FAIL:
      if (state.requestId !== action.requestId) return state;
      if (state.loaded) {
        return { ...state, loading: false, refreshing: false, refreshError: "Live updates are temporarily unavailable.", error: null };
      }
      return { ...state, loading: false, refreshing: false, error: action.payload, testimonials: [] };
    case TESTIMONIAL_CLEAR_ERROR:
      return { ...state, error: null };
    default:
      return state;
  }
};
