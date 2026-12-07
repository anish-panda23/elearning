// Feedback review: lists recent 👎 votes so real problems can become test questions.
// Prints no user IDs. Question and answer text appears only where the student agreed to share it.
//
//   node scripts/review-feedback.js             last 30 days
//   node scripts/review-feedback.js --days 7    last 7 days
require("dotenv").config();
const mongoose = require("mongoose");
const TutorAnswer = require("../models/TutorAnswer");

// What to check for each kind of 👎
const NEXT_STEP = {
  not_covered: "Check the notes: is this covered? If so, it may be a wrong refusal (notes, chunks or cutoff).",
  model_refused: "Search found notes, but the model refused. Check whether the notes answer it.",
  answered: "Read the answer: is it wrong, unclear or missing something? Add key points to a test question.",
};

async function main() {
  const daysArg = process.argv.indexOf("--days");
  const days = daysArg > -1 ? Number(process.argv[daysArg + 1]) : 30;
  if (!Number.isFinite(days) || days <= 0) throw new Error("--days must be a positive number");
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  await mongoose.connect(process.env.MONGO_URI);
  const rated = await TutorAnswer.find({ rating: { $ne: null }, ratedAt: { $gte: since } })
    .select("-_id -userId -answerId")
    .sort({ ratedAt: -1 })
    .lean();

  const down = rated.filter((r) => r.rating === "down");
  console.log(`\nFEEDBACK, last ${days} days: ${rated.length} votes, ${down.length} 👎`);

  // 👎 share by outcome and prompt version shows where problems cluster
  const groups = {};
  for (const r of rated) {
    const key = `${r.outcome} / ${r.promptVersion}`;
    groups[key] ??= { up: 0, down: 0 };
    groups[key][r.rating] += 1;
  }
  console.log("\nBy outcome / prompt version:");
  for (const [key, g] of Object.entries(groups)) {
    console.log(`  ${key.padEnd(28)} 👍 ${g.up}  👎 ${g.down}`);
  }

  console.log("\n👎 to review (newest first):");
  if (!down.length) console.log("  None.");
  for (const r of down) {
    console.log(`\n- ${r.ratedAt.toISOString().slice(0, 16)}  ${r.outcome}  ${r.promptVersion}  course ${r.courseId || "none"}`);
    if (r.consent && r.question) {
      console.log(`  Question: ${r.question}`);
      console.log(`  Answer:   ${(r.answer || "").replace(/\s+/g, " ").slice(0, 300)}`);
    } else {
      console.log("  (No text: the student didn't agree to share it.)");
    }
    console.log(`  Next: ${NEXT_STEP[r.outcome] || "Investigate."}`);
  }

  console.log(
    "\nTo turn a problem into a test: remove any personal details, then add the question to " +
      "eval/rag-dataset.json with the expected lecture and key points. Don't add it to rag-holdout.json."
  );
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Feedback review failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
