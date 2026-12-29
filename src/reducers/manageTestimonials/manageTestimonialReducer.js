import {
  MANAGE_TESTIMONIAL_REQUEST,
  MANAGE_TESTIMONIAL_SUCCESS,
  MANAGE_TESTIMONIAL_FAIL,
  MANAGE_TESTIMONIAL_FETCH_FAIL,
  MANAGE_TESTIMONIAL_ACTION_REQUEST,
  MANAGE_TESTIMONIAL_ACTION_FINISH,
  UPDATE_TESTIMONIAL_SUCCESS,
  DELETE_TESTIMONIAL_SUCCESS,
  CLEAR_MANAGE_TESTIMONIAL_ERROR,
} from "./manageTestimonialActionTypes";

export function manageTestimonialReducer(state, action) {
  switch (action.type) {
    case MANAGE_TESTIMONIAL_REQUEST:
      if (state.actionLoading) return state;
      return {
        ...state,
        fetchRequestId: action.requestId,
        loading: !state.loaded,
        refreshing: state.loaded,
        refreshError: null,
        // Do not erase an administrator mutation error on a background refresh.
        error: state.loaded ? state.error : null,
      };

    case MANAGE_TESTIMONIAL_SUCCESS:
      if (state.fetchRequestId !== action.requestId || state.actionLoading) return state;
      return {
        ...state,
        loading: false,
        loaded: true,
        refreshing: false,
        refreshError: null,
        testimonials: Array.isArray(action.payload) ? action.payload : [],
        error: state.loaded ? state.error : null,
      };

    case MANAGE_TESTIMONIAL_FETCH_FAIL:
      if (state.fetchRequestId !== action.requestId || state.actionLoading) return state;
      return {
        ...state,
        loading: false,
        refreshing: false,
        refreshError: state.loaded ? "Live updates are temporarily unavailable." : null,
        error: state.loaded ? state.error : action.payload,
      };

    case MANAGE_TESTIMONIAL_ACTION_REQUEST:
      return {
        ...state,
        actionLoading: true,
        fetchRequestId: null,
        loading: false,
        refreshing: false,
        error: null,
      };

    case MANAGE_TESTIMONIAL_ACTION_FINISH:
      return {
        ...state,
        actionLoading: false,
      };

    case UPDATE_TESTIMONIAL_SUCCESS:
      return {
        ...state,
        actionLoading: false,
        testimonials: state.testimonials.map((item) =>
          item._id === action.payload?._id ? action.payload : item,
        ),
        error: null,
      };

    case DELETE_TESTIMONIAL_SUCCESS:
      return {
        ...state,
        actionLoading: false,
        testimonials: state.testimonials.filter(
          (item) => item._id !== action.payload,
        ),
        error: null,
      };

    case MANAGE_TESTIMONIAL_FAIL:
      return {
        ...state,
        actionLoading: false,
        error: action.payload,
      };

    case CLEAR_MANAGE_TESTIMONIAL_ERROR:
      return {
        ...state,
        error: null,
      };

    default:
      return state;
  }
}
