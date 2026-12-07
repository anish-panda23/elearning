const mongoose = require("mongoose");

// Records are deleted automatically after this many days
const KEEP_DAYS = 90;

const TutorAnswerSchema = new mongoose.Schema({
  answerId: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  courseId: { type: String, default: null },
  outcome: { type: String, required: true },
  promptVersion: { type: String, required: true },
  model: { type: String, required: true },
  rating: { type: String, enum: ["up", "down"], default: null },
  ratedAt: { type: Date, default: null },
  // The question and answer are saved only if the student agrees
  consent: { type: Boolean, default: false },
  question: { type: String, maxlength: 2000, default: null },
  answer: { type: String, maxlength: 8000, default: null },
  createdAt: { type: Date, default: Date.now },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + KEEP_DAYS * 24 * 60 * 60 * 1000),
  },
});

// MongoDB deletes each record once its expiresAt time has passed
TutorAnswerSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("TutorAnswer", TutorAnswerSchema);