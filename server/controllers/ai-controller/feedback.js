const TutorAnswer = require("../../models/TutorAnswer");
const { recordTutorFeedback } = require("../../helpers/ai-metrics");

const RATINGS = ["up", "down"];

// POST /ai/feedback  { answerId, rating, consent?, question?, answer? }
const handleTutorFeedback = async (req, res) => {
  try {
    const { answerId, rating, consent = false, question, answer } = req.body || {};

    // 1. Check the request before using it
    if (typeof answerId !== "string" || !answerId || answerId.length > 100) {
      return res.status(400).json({ success: false, message: "answerId is required" });
    }
    if (!RATINGS.includes(rating)) {
      return res.status(400).json({ success: false, message: "rating must be 'up' or 'down'" });
    }
    if (typeof consent !== "boolean") {
      return res.status(400).json({ success: false, message: "consent must be true or false" });
    }

    // 2. Save the text only with consent. Without it, remove any text saved earlier.
    const update = {
      rating,
      ratedAt: new Date(),
      consent,
      question: consent && typeof question === "string" ? question.slice(0, 2000) : null,
      answer: consent && typeof answer === "string" ? answer.slice(0, 8000) : null,
    };

    // 3. Match the answer ID AND the logged-in student, so nobody can vote on someone else's answer
    const before = await TutorAnswer.findOneAndUpdate(
      { answerId, userId: String(req.user._id) },
      update,
      { runValidators: true }
    );

    if (!before) {
      return res.status(404).json({ success: false, message: "Answer not found" });
    }

    const changed = before.rating !== rating;
    // Count only new or changed votes, so ticking the consent box doesn't count twice
    if (changed) {
      recordTutorFeedback({ rating, outcome: before.outcome, promptVersion: before.promptVersion });
    }

    return res.json({ success: true, rating, changed });
  } catch (err) {
    console.error("Tutor feedback error:", err.message);
    return res.status(500).json({ success: false, message: "Could not save feedback" });
  }
};

// DELETE /ai/feedback → removes every tutor answer record (votes and shared text) of the logged-in student
const handleDeleteMyTutorData = async (req, res) => {
  try {
    const { deletedCount } = await TutorAnswer.deleteMany({ userId: String(req.user._id) });
    return res.json({ success: true, deleted: deletedCount });
  } catch (err) {
    console.error("Tutor data delete error:", err.message);
    return res.status(500).json({ success: false, message: "Could not delete your data" });
  }
};

module.exports = { handleTutorFeedback, handleDeleteMyTutorData };