// AI Controller — plain JS, runs in the main server.js process on port 5001
const Course = require("../../models/Course");
const {client, MODEL}= require("../../helpers/llm");
const { buildTutorMessages, getCourseContext } = require("../../helpers/tutor");
const { recordTutorRequest } = require("../../helpers/ai-metrics");
const { randomUUID } = require("crypto");
const TutorAnswer = require("../../models/TutorAnswer");
const { canUseCourseAI } = require("../../helpers/course-access");

// Students can rate these. Errors and cancelled answers have nothing to rate.
const RATEABLE_OUTCOMES = ["answered", "model_refused", "not_covered"];

// Saves a record without the question or answer text, and returns its ID.
// If saving fails, the student still gets the answer, just without vote buttons.
async function saveAnswerRecord({ userId, courseId, outcome, promptVersion, model }) {
  if (!RATEABLE_OUTCOMES.includes(outcome)) return null;
  try {
    const answerId = randomUUID();
    await TutorAnswer.create({ answerId, userId, courseId, outcome, promptVersion, model });
    return answerId;
  } catch (err) {
    console.error("Could not save the tutor answer record:", err.message);
    return null;
  }
}

/* ─── Simple pseudo-embedding (no external API needed) ───── */
function getPseudoEmbedding(text) {
  const vec = new Array(128).fill(0);
  for (let i = 0; i < text.length; i++) {
    vec[text.charCodeAt(i) % 128] += 1;
  }
  return vec;
}

function cosineSimilarity(a, b) {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB) || 1);
}

/* ─── Static knowledge base (mock RAG docs) ──────────────── */
const KNOWLEDGE_BASE = [
  {
    id: "kb-1",
    title: "JavaScript Event Loop & Async",
    content:
      "JavaScript is single-threaded and uses an event loop to handle asynchronous operations. Promises represent future values with pending, fulfilled, or rejected states. Async/await is syntactic sugar built on top of Promises, making asynchronous code easier to read and write.",
    tags: ["javascript", "async", "promises", "event loop"],
  },
  {
    id: "kb-2",
    title: "React Components & Hooks",
    content:
      "React components can be functional or class-based. Functional components use Hooks like useState for local state, useEffect for side effects, useContext for consuming context, and useMemo/useCallback for performance optimisation.",
    tags: ["react", "hooks", "components", "useState", "useEffect"],
  },
  {
    id: "kb-3",
    title: "Node.js Streams & Buffers",
    content:
      "Node.js streams process data in chunks without loading everything into memory. There are four types: Readable, Writable, Duplex, and Transform. Buffer is a fixed-size chunk of memory used to store binary data.",
    tags: ["nodejs", "streams", "buffers", "memory"],
  },
  {
    id: "kb-4",
    title: "REST API Design Principles",
    content:
      "REST APIs use HTTP methods: GET to read, POST to create, PUT/PATCH to update, DELETE to remove. Resources are identified by URLs. Status codes communicate outcomes: 200 OK, 201 Created, 400 Bad Request, 401 Unauthorized, 404 Not Found, 500 Server Error.",
    tags: ["api", "rest", "http", "express"],
  },
  {
    id: "kb-5",
    title: "MongoDB & Mongoose",
    content:
      "MongoDB is a NoSQL document database that stores data as BSON. Mongoose provides schema-based modelling for MongoDB in Node.js. Key concepts: Schema, Model, Document, populate (join), indexes, and aggregation pipelines.",
    tags: ["mongodb", "mongoose", "database", "nosql"],
  },
  {
    id: "kb-6",
    title: "CSS Flexbox & Grid",
    content:
      "Flexbox is a one-dimensional layout system ideal for rows or columns. Grid is two-dimensional and ideal for full-page layouts. Key flex properties: display:flex, flex-direction, justify-content, align-items, gap. Key grid properties: grid-template-columns, grid-template-rows, grid-area.",
    tags: ["css", "flexbox", "grid", "layout"],
  },
  {
    id: "kb-7",
    title: "Authentication & JWT",
    content:
      "JWT (JSON Web Token) is a compact, URL-safe token format. A JWT contains three parts: header, payload, signature. Access tokens are short-lived; refresh tokens are long-lived. Never store sensitive data in the JWT payload as it is base64-encoded, not encrypted.",
    tags: ["auth", "jwt", "security", "tokens"],
  },
  {
    id: "kb-8",
    title: "Python Data Types & OOP",
    content:
      "Python has built-in types: int, float, str, list, tuple, dict, set. OOP in Python uses classes with __init__ for constructors, self for instance reference, and supports inheritance and polymorphism. List comprehensions provide concise ways to create lists.",
    tags: ["python", "oop", "classes", "data types"],
  },
];

// pre-compute embeddings once
KNOWLEDGE_BASE.forEach((doc) => {
  doc.embedding = getPseudoEmbedding(doc.tags.join(" ") + " " + doc.content);
});

/* ─── In-memory quiz cache (no Redis required) ────────────── */
const quizCache = new Map();

/* ─── Quiz bank keyed by topic tags ──────────────────────── */
const QUIZ_BANK = {
  javascript: [
    {
      id: "q-js-1",
      question: "What is the JavaScript event loop responsible for?",
      options: [
        "Running synchronous code only",
        "Managing asynchronous callbacks and the call stack",
        "Compiling JavaScript to machine code",
        "Handling DOM mutations directly",
      ],
      correctAnswerIndex: 1,
      explanation: "The event loop monitors the call stack and callback queue, pushing callbacks onto the stack when it is empty.",
    },
    {
      id: "q-js-2",
      question: "Which statement about async/await is correct?",
      options: [
        "It makes JavaScript multi-threaded",
        "It blocks the main thread completely",
        "It is syntactic sugar built on top of Promises",
        "It replaces the need for functions entirely",
      ],
      correctAnswerIndex: 2,
      explanation: "async/await is syntactic sugar that makes Promise-based code look synchronous without blocking the thread.",
    },
    {
      id: "q-js-3",
      question: "What does a Promise's 'fulfilled' state mean?",
      options: [
        "The async operation is still running",
        "The async operation completed successfully with a value",
        "The async operation failed with an error",
        "The promise was cancelled",
      ],
      correctAnswerIndex: 1,
      explanation: "A fulfilled Promise means the asynchronous operation completed and produced a resulting value.",
    },
  ],
  react: [
    {
      id: "q-react-1",
      question: "Which React Hook is used to perform side effects?",
      options: ["useState", "useContext", "useEffect", "useReducer"],
      correctAnswerIndex: 2,
      explanation: "useEffect runs after render and is used for fetching data, subscriptions, or manually changing the DOM.",
    },
    {
      id: "q-react-2",
      question: "What does useState return?",
      options: [
        "Only the current state value",
        "A state value and a setter function",
        "An observable stream",
        "A Redux store slice",
      ],
      correctAnswerIndex: 1,
      explanation: "useState returns an array: [currentState, setterFunction]. Destructuring it gives you both.",
    },
  ],
  nodejs: [
    {
      id: "q-node-1",
      question: "Which type of Node.js stream allows both reading and writing?",
      options: ["Readable", "Writable", "Transform", "Duplex"],
      correctAnswerIndex: 3,
      explanation: "A Duplex stream is both readable and writable, like a TCP socket.",
    },
  ],
  css: [
    {
      id: "q-css-1",
      question: "Which CSS property defines the direction of flex items?",
      options: ["flex-wrap", "flex-direction", "align-items", "justify-content"],
      correctAnswerIndex: 1,
      explanation: "flex-direction sets whether items flow in a row or column.",
    },
  ],
  default: [
    {
      id: "q-gen-1",
      question: "What does REST stand for?",
      options: [
        "Remote Execution of Server Tasks",
        "Representational State Transfer",
        "Real-time Event Streaming Technology",
        "Recursive Encoding of Static Types",
      ],
      correctAnswerIndex: 1,
      explanation: "REST is an architectural style for distributed hypermedia systems using HTTP.",
    },
    {
      id: "q-gen-2",
      question: "Which HTTP method is idempotent and used to read a resource?",
      options: ["POST", "PUT", "GET", "PATCH"],
      correctAnswerIndex: 2,
      explanation: "GET is safe and idempotent — calling it multiple times does not change server state.",
    },
  ],
};

/* ════════════════════════════════════════════════════════════
   1.  SSE Streaming AI Q&A (RAG)
════════════════════════════════════════════════════════════ */


// Prompt building (course info + RAG notes) lives in helpers/tutor.js, shared with the eval scripts

const handleAICourseAskStream = async (req, res) => {
  // POST body, so questions don't end up in URLs, browser history or proxy logs
  const { question, courseId } = req.body || {};

  if (typeof question !== "string" || !question.trim() || question.length > 1000) {
    return res.status(400).json({ success: false, message: "question is required (1-1000 characters)" });
  }
  if (courseId != null && typeof courseId !== "string") {
    return res.status(400).json({ success: false, message: "courseId must be a string" });
  }
  // Only students who bought the course, its instructor and admins can ask about it
  if (!(await canUseCourseAI(req.user, courseId))) {
    return res.status(403).json({ success: false, message: "You don't have access to this course" });
  }

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", process.env.CLIENT_URL || "http://localhost:5173");

  const send = (token, done = false, extra = {}) => {
    res.write(`data: ${JSON.stringify({ token, done, ...extra })}\n\n`);
  };

  // Stop generating if the student closes the chat mid-answer
  const abortController = new AbortController();
  res.on("close", () => abortController.abort());

   const startedAt = performance.now();
  let firstTokenMs = null;
  let outcome = "error";
  let model = "none";
  let promptVersion = "none";
  let score = null;
  let usage = null;

  try {
    const tutor = await buildTutorMessages(question, courseId);
    promptVersion = tutor.promptVersion;
    score = tutor.retrieval.chunks[0]?.score ?? null;

    if (tutor.fixedReply) {
      outcome = tutor.fixedOutcome;
      const answerId = await saveAnswerRecord({
        userId: String(req.user._id),
        courseId: typeof courseId === "string" && courseId ? courseId : null,
        outcome,
        promptVersion,
        model,
      });
      send(tutor.fixedReply, true, { answerId });
    } else {
      model = MODEL;
      let answer = "";
      const stream = await client.chat.completions.create({
        model: MODEL,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: 1200,
        messages: tutor.messages,
      }, { signal: abortController.signal });

      for await (const chunk of stream) {
        if (chunk.usage) usage = chunk.usage;
        const text = chunk.choices[0]?.delta?.content;
        if (text) {
          if (firstTokenMs === null) firstTokenMs = performance.now() - startedAt;
          answer += text; // used for the check below; never logged
          send(text);
        }
      }

      // When a student leaves, the stream can stop without an error
      if (abortController.signal.aborted) {
        outcome = "cancelled";
      } else {
        outcome = /^\W*this isn.t covered in the course notes/i.test(answer) ? "model_refused" : "answered";
        const answerId = await saveAnswerRecord({
          userId: String(req.user._id),
          courseId: typeof courseId === "string" && courseId ? courseId : null,
          outcome,
          promptVersion,
          model,
        });
        send("", true, { answerId });
      }
    }
  } catch (err) {
    if (abortController.signal.aborted) {
      outcome = "cancelled";
    } else {
      outcome = "error";
      console.error("AI stream error:", err.message);
      send(" The AI assistant is unavailable right now. Please try again later.", true);
    }
  } finally {
    recordTutorRequest({
      outcome,
      model,
      promptVersion,
      durationMs: performance.now() - startedAt,
      firstTokenMs,
      usage,
      score,
    });
  }

  if (!res.writableEnded) res.end();
};

async function generateQuizWithAI(courseId, lectureTitle) {
  const courseContext = await getCourseContext(courseId);
  const response = await client.chat.completions.create({
    model: MODEL,
    max_tokens: 1200,
    temperature: 0.3,
    response_format: { type: "json_object" },
    messages:[
      {
        role: 'system',
        content: "You write multiple-choice quiz questions for programming students." +
                 "Reply with JSON only, in exactly this shape: " +
                 '{"questions":[{"question":"...",options":["a","b","c","d"],"correctAnswerIndex":0,"explanation":"..."}]}.'+
                 "Write exactly 3 questions.Ecah has exactly 4 options and one correct answer." +
                 "correctAnswereIndex is the position of the correct option (0 to 3. Vary which position is correct."
      },
      {role: 'user', content: `Generate 3 multiple-choice questions for the lecture "${lectureTitle}" in the course context:\n${courseContext}`},
    ]
  });
  const text = response.choices[0]?.message?.content;
  const data = JSON.parse(text);
  const valid = (data.questions || []).filter(
    (q) =>
      typeof q.question === "string" &&
      Array.isArray(q.options) &&
      q.options.length === 4 &&
      Number.isInteger(q.correctAnswerIndex) &&
      q.correctAnswerIndex >= 0 &&
      q.correctAnswerIndex <= 3
  );

  if (valid.length < 3) throw new Error("AI returned an invalid quiz");

  return valid.slice(0, 3).map((q, i) => ({
    id: `ai-${Date.now()}-${i}`,
    question: q.question,
    options: q.options,
    correctAnswerIndex: q.correctAnswerIndex,
    explanation: q.explanation || "",
  }));
}

/* ════════════════════════════════════════════════════════════
   2.  Auto-Generated Quiz (with in-memory cache)
════════════════════════════════════════════════════════════ */
const handleGenerateQuiz = async (req, res) => {
  try {
    const { courseId, lectureTitle } = req.body || {};
    if ((courseId != null && typeof courseId !== "string") ||
        (lectureTitle != null && (typeof lectureTitle !== "string" || lectureTitle.length > 200))) {
      return res.status(400).json({ success: false, message: "Invalid courseId or lectureTitle" });
    }
    if (!(await canUseCourseAI(req.user, courseId))) {
      return res.status(403).json({ success: false, message: "You don't have access to this course" });
    }
    const cacheKey = `quiz:${courseId || "default"}:${lectureTitle || ""}`;

    if (quizCache.has(cacheKey)) {
      return res.json({ success: true, source: "cache", quiz: quizCache.get(cacheKey) });
    }
        try {
      const quiz = await generateQuizWithAI(courseId, lectureTitle);
      quizCache.set(cacheKey, quiz);
      setTimeout(() => quizCache.delete(cacheKey), 7200 * 1000);
      return res.json({ success: true, source: "ai", quiz });
    } catch (err) {
      console.error("AI quiz failed, using question bank:", err.message);
    }

    // Try to look up course title to pick relevant questions
    let topicKey = "default";
    const titleLower = (lectureTitle || "").toLowerCase();

    if (titleLower.includes("javascript") || titleLower.includes("js") || titleLower.includes("async") || titleLower.includes("promise")) {
      topicKey = "javascript";
    } else if (titleLower.includes("react") || titleLower.includes("hook") || titleLower.includes("component")) {
      topicKey = "react";
    } else if (titleLower.includes("node") || titleLower.includes("stream") || titleLower.includes("buffer")) {
      topicKey = "nodejs";
    } else if (titleLower.includes("css") || titleLower.includes("flex") || titleLower.includes("grid") || titleLower.includes("style")) {
      topicKey = "css";
    }

    // If we have specific questions, use them; otherwise mix default
    const pool = [...(QUIZ_BANK[topicKey] || []), ...QUIZ_BANK.default];
    // Shuffle and pick 3
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, 3);

    quizCache.set(cacheKey, shuffled);
    // Auto-expire after 2 hours
    setTimeout(() => quizCache.delete(cacheKey), 7200 * 1000);

    return res.json({ success: true, source: "generated", quiz: shuffled });
  } catch (err) {
    console.error("Quiz generation error:", err);
    return res.status(500).json({ success: false, message: "Quiz generation failed" });
  }
};
async function parseSearchWithAI(queryStr) {
  const response = await client.chat.completions.create({
    model: MODEL,
    max_tokens: 200,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "Extract course search filters from the user's request. Reply with JSON only, in this shape: " +
          '{"keywords":["python"],"level":"beginner","maxPrice":20}. ' +
          'keywords: 1-4 topic words only, never filler like "course", "learn" or "for". ' +
          'level: "beginner", "intermediate", "advanced" or null. ' +
          'maxPrice: a number or null. "free" means 0, "cheap" means 20.',
      },
      { role: "user", content: queryStr },
    ],
  });

  const data = JSON.parse(response.choices[0].message.content);

  return {
    keywords: Array.isArray(data.keywords) ? data.keywords.filter((k) => typeof k === "string").slice(0, 4) : [],
    level: ["beginner", "intermediate", "advanced"].includes(data.level) ? data.level : null,
    maxPrice: typeof data.maxPrice === "number" && data.maxPrice >= 0 ? data.maxPrice : 9999,
  };
}

/* ════════════════════════════════════════════════════════════
   3.  Natural-Language Smart Course Search
════════════════════════════════════════════════════════════ */
const handleSmartCourseSearch = async (req, res) => {
  try {
    const queryStr = String(req.query.query || "").toLowerCase();

    let maxPrice = 9999;
    let level = null;
    let keywords = [];

    // Price intent
    const priceMatch = queryStr.match(/under\s*\$?(\d+)/i);
    if (priceMatch) maxPrice = Number(priceMatch[1]);

    // Level intent
    if (queryStr.includes("beginner") || queryStr.includes("basic") || queryStr.includes("introduction")) level = "beginner";
    if (queryStr.includes("intermediate")) level = "intermediate";
    if (queryStr.includes("advanced") || queryStr.includes("expert")) level = "advanced";

    // Topic keywords
    const topicWords = queryStr
      .replace(/under \$?\d+/gi, "")
      .replace(/(beginner|intermediate|advanced|basic|introduction|expert)/gi, "")
      .split(/\s+/)
      .filter((w) => w.length > 2);
    keywords = topicWords;
        try {
      const ai = await parseSearchWithAI(queryStr);
      maxPrice = ai.maxPrice;
      level = ai.level;
      keywords = ai.keywords;
    } catch (err) {
      console.error("AI search failed, using rules:", err.message);
    }

    // Build MongoDB query
    const dbQuery = { pricing: { $lte: maxPrice } };
    if (level) dbQuery.level = level;
    if (keywords.length) {
      dbQuery.$or = keywords.map((kw) => ({
        $or: [
          { title: { $regex: kw, $options: "i" } },
          { category: { $regex: kw, $options: "i" } },
          { description: { $regex: kw, $options: "i" } },
        ],
      }));
    }

    const courses = await Course.find(dbQuery).limit(6).select("_id title pricing level category image").lean();

    return res.json({
      success: true,
      parsedIntent: { maxPrice, level, keywords },
      results: courses,
    });
  } catch (err) {
    console.error("Smart search error:", err);
    return res.status(500).json({ success: false, message: "Smart search failed" });
  }
};

module.exports = { handleAICourseAskStream, handleGenerateQuiz, handleSmartCourseSearch };
