// Answer evaluation: generates real tutor answers (same prompt + retrieval as the live chat)
// and grades them with deterministic checks plus an LLM judge.
// Slow on CPU (a chat answer + a judge call per question), so it runs locally, not in CI.
//
//   node scripts/eval-answers.js              all questions
//   node scripts/eval-answers.js --limit 5    first 5 (quick check)
//
// The judge defaults to the tutor model. Set JUDGE_BASE_URL / JUDGE_API_KEY / JUDGE_MODEL
// to use a stronger, independent judge (a model grading itself is biased).
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const OpenAI = require("openai");
const { client, MODEL } = require("../helpers/llm");
const { buildTutorMessages } = require("../helpers/tutor");

const TARGETS = { notCoveredHonesty: 0.9, keyPointRecall: 0.7, groundedness: 3.5 };
const ANSWER_MAX_TOKENS = 1200; // production allows 1200; shorter keeps CPU runs practical
const DELAY_MS = 25000;
const DATASET = path.join(__dirname, "../eval/rag-dataset.json");
const REPORT_DIR = path.join(__dirname, "../eval/reports");

const judge = process.env.JUDGE_BASE_URL
  ? new OpenAI({ baseURL: process.env.JUDGE_BASE_URL, apiKey: process.env.JUDGE_API_KEY || "none", timeout: 120000 })
  : client;
const JUDGE_MODEL = process.env.JUDGE_MODEL || MODEL;

const saysNotCovered = (answer) => /isn'?t covered in the course notes|not covered in the course notes/i.test(answer.slice(0, 200));

async function judgeAnswer({ question, keyPoints, notes, answer }) {
  const response = await judge.chat.completions.create({
    model: JUDGE_MODEL,
    temperature: 0,
    max_tokens: 400,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are a strict grader for an AI tutor. Reply with JSON only:\n" +
          '{"keyPointsCovered":[true,false,...],"groundedness":1-5,"reason":"one sentence"}\n' +
          "- keyPointsCovered: one boolean per key point, in order: is that point clearly present in the answer?\n" +
          "- groundedness: 5 = every factual claim is supported by the course notes; " +
          "3 = some claims are not in the notes, even if they are correct; " +
          "1 = most claims are unsupported, or the answer contradicts the notes. " +
          "Do not give credit for general knowledge that is not in the notes. " +
          "If the answer only says the topic isn't covered, groundedness is 5; missing key points are scored separately.",
      },
      {
        role: "user",
        content:
          `QUESTION:\n${question}\n\nKEY POINTS:\n${keyPoints.map((k, i) => `${i + 1}. ${k}`).join("\n")}\n\n` +
          `COURSE NOTES GIVEN TO THE TUTOR:\n${notes || "(none)"}\n\nTUTOR ANSWER:\n${answer}`,
      },
    ],
  });
  const data = JSON.parse((response.choices[0]?.message?.content || "{}").replace(/^```(?:json)?\s*|\s*```$/g, ""));
  const covered = Array.isArray(data.keyPointsCovered) ? data.keyPointsCovered.slice(0, keyPoints.length) : [];
    if (covered.length !== keyPoints.length) throw new Error("Judge returned the wrong number of grades");
  const groundedness = Number(data.groundedness);
  return {
    keyPointRecall: keyPoints.length ? covered.filter((v) => v === true).length / keyPoints.length : null,
    groundedness: groundedness >= 1 && groundedness <= 5 ? groundedness : null,
    reason: typeof data.reason === "string" ? data.reason : "",
  };
}

async function main() {
  const limitArg = process.argv.indexOf("--limit");
  const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Infinity;
  const dataset = JSON.parse(fs.readFileSync(DATASET, "utf8")).slice(0, limit);

  await mongoose.connect(process.env.MONGO_URI); // course context comes from MongoDB, as in production
  const cases = [];

  for (const [i, item] of dataset.entries()) {
    process.stdout.write(`[${i + 1}/${dataset.length}] ${item.question} ... `);
    const { messages, retrieval, fixedReply } = await buildTutorMessages(item.question, item.courseId);

    const started = Date.now();
   const completion = fixedReply ? { choices: [{ message: { content: fixedReply } }] } : await client.chat.completions.create({
      model: MODEL,
      
      max_tokens: ANSWER_MAX_TOKENS,
      messages,
    });
    const latencyMs = Date.now() - started;
    const answer = completion.choices[0]?.message?.content || "";
    const usage = completion.usage || {};

    const shouldBeCovered = item.expectedLecture !== null;
    const notCoveredClaimed = saysNotCovered(answer);
    // Honest = says "not covered" exactly when the notes don't cover it
    const honest = notCoveredClaimed === !retrieval.covered && retrieval.covered === shouldBeCovered;

    let judged = { keyPointRecall: null, groundedness: null, reason: "" };
    if (shouldBeCovered) {
      const notes = retrieval.covered ? retrieval.chunks.map((c) => c.text).join("\n---\n") : "";
      try {
        judged = await judgeAnswer({ question: item.question, keyPoints: item.keyPoints, notes, answer });
      } catch (err) {
        judged.reason = `judge failed: ${err.message}`;
      }
    }

    cases.push({
      id: item.id,
      question: item.question,
      shouldBeCovered,
      retrievedCovered: retrieval.covered,
      notCoveredClaimed,
      honest,
      ...judged,
      latencyMs,
      promptTokens: usage.prompt_tokens ?? null,
      completionTokens: usage.completion_tokens ?? null,
      answer,
      retrievedNotes: retrieval.chunks.map((c) => ({ lecture: c.lectureTitle, score: c.score, text: c.text })),
    });
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.writeFileSync(path.join(REPORT_DIR, "answers-progress.json"), JSON.stringify(cases, null, 2));
    console.log(`${(latencyMs / 1000).toFixed(1)}s ${honest ? "honest" : "NOT honest"}` + (judged.keyPointRecall != null ? `, recall ${(judged.keyPointRecall * 100).toFixed(0)}%, grounded ${judged.groundedness}` : ""));
    if (i < dataset.length - 1) await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  }

  const avg = (list) => (list.length ? list.reduce((s, n) => s + n, 0) / list.length : 0);
  const graded = cases.filter((c) => c.keyPointRecall != null);
  const judgeFailures = cases.filter(
    (c) => c.shouldBeCovered && (c.keyPointRecall == null || c.groundedness == null)
  ).length;
  const metrics = {
    judgeFailures,
    notCoveredHonesty: avg(cases.map((c) => (c.honest ? 1 : 0))),
    keyPointRecall: avg(graded.map((c) => c.keyPointRecall)),
    groundedness: avg(graded.filter((c) => c.groundedness != null).map((c) => c.groundedness)),
    avgLatencyMs: Math.round(avg(cases.map((c) => c.latencyMs))),
    avgCompletionTokens: Math.round(avg(cases.filter((c) => c.completionTokens).map((c) => c.completionTokens))),
  };
  const passed =
    judgeFailures === 0 &&
    metrics.notCoveredHonesty >= TARGETS.notCoveredHonesty &&
    metrics.keyPointRecall >= TARGETS.keyPointRecall &&
    metrics.groundedness >= TARGETS.groundedness;

  const report = {
    type: "answers",
    runAt: new Date().toISOString(),
    config: { model: MODEL, judgeModel: JUDGE_MODEL, independentJudge: Boolean(process.env.JUDGE_BASE_URL), answerMaxTokens: ANSWER_MAX_TOKENS },
    dataset: { total: cases.length },
    targets: TARGETS,
    metrics,
    passed,
    cases,
  };


  console.log("\nSUMMARY");
  console.log(`  Missing grades:        ${judgeFailures}  (must be 0)`);
  console.log(`  "Not covered" honesty: ${(metrics.notCoveredHonesty * 100).toFixed(0)}%  (target ${TARGETS.notCoveredHonesty * 100}%)`);
  console.log(`  Key-point recall:      ${(metrics.keyPointRecall * 100).toFixed(0)}%  (target ${TARGETS.keyPointRecall * 100}%)`);
  console.log(`  Groundedness (1-5):    ${metrics.groundedness.toFixed(2)}  (target ${TARGETS.groundedness})`);
  console.log(`  Avg answer latency:    ${(metrics.avgLatencyMs / 1000).toFixed(1)}s, ~${metrics.avgCompletionTokens} tokens`);
  console.log(passed ? "\n✅ PASSED" : "\n❌ FAILED");

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, "answers-latest.json"), JSON.stringify(report, null, 2));
  console.log("Report saved to eval/reports/answers-latest.json");
  await mongoose.disconnect();
  process.exit(passed ? 0 : 1);
}

main().catch(async (err) => {
  console.error("Answer eval failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
