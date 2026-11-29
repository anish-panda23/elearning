const express = require("express");
const rateLimit = require("express-rate-limit");
     
const authenticate = require("../../middleware/auth-middleware");
const {
  handleAICourseAskStream,
  handleGenerateQuiz,
  handleSmartCourseSearch,
} = require("../../controllers/ai-controller/index");

const router = express.Router();
router.use(authenticate);
router.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.user._id),
  message:{ success: false, message: "Too many AI requests. Please wait a minute"}
}))

// GET  /ai/ask-stream?question=...&courseId=...  → SSE streaming RAG answer
router.get("/ask-stream", handleAICourseAskStream);

// POST /ai/generate-quiz                         → returns 3 MCQ questions
router.post("/generate-quiz", handleGenerateQuiz);

// GET  /ai/smart-search?query=...               → NL intent-parsed course search
router.get("/smart-search", handleSmartCourseSearch);

module.exports = router;
