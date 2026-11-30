// Builds the AI tutor's prompt. Shared by the live chat (ai-controller) and the evaluation
// scripts, so what we evaluate is exactly what students get.
const Course = require("../models/Course");
const { searchChunks, MIN_RELEVANCE_SCORE } = require("./rag");

const TUTOR_SYSTEM_PROMPT =
  "You are a friendly, patient tutor on an e-learning platform.\n\n" +
  "By default, give a full explanation:\n" +
  "1. A simple one-line definition.\n" +
  "2. How it works, step by step.\n" +
  "3. A code example with comments.\n" +
  "4. A common mistake or tip.\n\n" +
  "Adjust the length to what the student asks for:\n" +
  "- If they say 'short', 'briefly', 'in one line' or 'tl;dr', answer in 1-3 sentences, no sections.\n" +
  "- If they say 'in detail' or 'explain deeply', go further with more examples.\n\n" +
  "Use markdown code blocks for code. If you are not sure about something, say so instead of guessing.";
  // Used when we have matching course notes. Accuracy matters more than a fixed format.
const COURSE_SYSTEM_PROMPT =
  "You are a friendly, patient tutor answering from course notes.\n\n" +
  "- Answer the question directly, using only facts in the course details and notes.\n" +
  "- Do not add methods, packages, causes, steps or tips that are not in them.\n" +
  "- Include code only if it appears in the notes. Do not write new code.\n" +
  "- Do not combine separate facts to create a new cause or explanation.\n" +
  "- A short, complete answer is better than a longer one with unsupported details.\n" +
  "- Follow requests for a shorter or more detailed answer, but stay within the notes.\n" +
  "Use markdown code blocks for code.";

const NOT_COVERED_REPLY = "This isn't covered in the course notes. Please ask a question about this course.";
const NOTES_UNAVAILABLE_REPLY = "The course notes are unavailable right now. Please try again later.";

async function getCourseContext(courseId) {
  if (!courseId) return "";
  try {
    const course = await Course.findById(courseId).select("title description level curriculum.title").lean();
    if (!course) return "";
    const lectures = course.curriculum.map((lecture, i) => `${i + 1}. ${lecture.title}`).join("\n");
    return (
      `\n\nThe student is taking the course "${course.title}" (${course.level} level).\n` +
      `Course description: ${course.description}\n` +
      `Lectures:\n${lectures}\n` +
      "Relate your answers to this course when it makes sense."
    );
  } catch (err) {
    console.error("Error fetching course context:", err.message);
    return "";
  }
}

// Returns the prompt text plus what was retrieved, so evaluation can check grounding
async function getNotesContext(question, courseId) {
  if (!courseId) return { text: "", chunks: [], covered: false };
  try {
    const chunks = await searchChunks(question, courseId);
    // Search always returns the closest chunks, even for unrelated questions.
    // If even the best one scores low, the notes don't cover this: the code decides, not the model.
    if (!chunks.length || chunks[0].score < MIN_RELEVANCE_SCORE) {
            return { text: "", chunks, covered: false, fixedReply: NOT_COVERED_REPLY };
    }
    const notes = chunks.map((c, i) => `[Note ${i + 1} — lecture: ${c.lectureTitle}]\n${c.text}`).join("\n\n");
    return {
      text:
        "\n\nCOURSE NOTES (from this course's lectures, most relevant first):\n" +
        notes +
               "\n\nAnswer using only the course details and notes above. Do not add outside facts. " +
               "You may explain them simply. Only include a step, example or tip if they support it. " +
               `If they don't answer the question, reply only with: "${NOT_COVERED_REPLY}" ` +
               "These rules override the default answer format.",
      chunks,
      covered: true,
    };
  } catch (err) {
        console.error("RAG search failed:", err.message);
        return { text: "", chunks: [], covered: false, fixedReply: NOTES_UNAVAILABLE_REPLY };
  }
}

async function buildTutorMessages(question, courseId) {
  const [courseContext, notes] = await Promise.all([
    getCourseContext(courseId),
    getNotesContext(question, courseId),
  ]);
  return {
    messages: [
            {
        role: "system",
        content: (notes.covered ? COURSE_SYSTEM_PROMPT : TUTOR_SYSTEM_PROMPT) + courseContext + notes.text,
      },
      { role: "user", content: question },
    ],
    retrieval: { chunks: notes.chunks, covered: notes.covered },
    fixedReply: notes.fixedReply,
        promptVersion: notes.fixedReply ? "none" : notes.covered ? "course-v2" : "general-v1",
    fixedOutcome:
      notes.fixedReply === NOT_COVERED_REPLY ? "not_covered" : notes.fixedReply ? "notes_unavailable" : null,
  };
}

module.exports = { buildTutorMessages, getCourseContext };
