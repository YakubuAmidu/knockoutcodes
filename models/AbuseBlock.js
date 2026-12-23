import mongoose from "mongoose";

// Contact throttling is independent of coaching bookings.
const abuseBlockSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  reason: { type: String, default: "abuse" },
  hits: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

export default mongoose.models.AbuseBlock ||
  mongoose.model("AbuseBlock", abuseBlockSchema, "abuseblocks");
