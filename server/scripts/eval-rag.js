// Retrieval evaluation: does search find the right lecture, and does the relevance
// threshold correctly decide "covered" vs "not covered"?
// Fast (embeddings + Elasticsearch only, no chat model), so it can run in CI.
//
//   node scripts/eval-rag.js            run and print a report
//   exit code 0 = passed targets, 1 = failed (CI uses this as a quality gate)
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { searchChunks, MIN_RELEVANCE_SCORE, CHUNK_WORDS, OVERLAP_WORDS } = require("../helpers/rag");
const { EMBED_MODEL } = require("../helpers/llm");

const TARGETS = { hitRate: 0.85, mrr: 0.7, coverageAccuracy: 0.85 };
const K = 4;
const HOLDOUT = process.argv.includes("--holdout");
const DATASET = path.join(__dirname, "../eval", HOLDOUT ? "rag-holdout.json" : "rag-dataset.json");
const REPORT_NAME = HOLDOUT ? "retrieval-holdout.json" : "retrieval-latest.json";
const REPORT_DIR = path.join(__dirname, "../eval/reports");

async function evaluate() {
  const dataset = JSON.parse(fs.readFileSync(DATASET, "utf8"));
  const cases = [];

  for (const item of dataset) {
    const started = Date.now();
    const chunks = await searchChunks(item.question, item.courseId, K);
    const latencyMs = Date.now() - started;

    const topScore = chunks[0]?.score ?? 0;
    const shouldBeCovered = item.expectedLecture !== null;
    const predictedCovered = topScore >= MIN_RELEVANCE_SCORE;
    // Rank of the first chunk from the expected lecture (1 = top result, 0 = not found)
    const rank = shouldBeCovered ? chunks.findIndex((c) => c.lectureTitle === item.expectedLecture) + 1 : 0;

    cases.push({
      id: item.id,
      question: item.question,
      expectedLecture: item.expectedLecture,
      shouldBeCovered,
      predictedCovered,
      coverageCorrect: predictedCovered === shouldBeCovered,
      rank,
      hit: shouldBeCovered ? rank > 0 : null,
      reciprocalRank: rank > 0 ? 1 / rank : 0,
      topScore: Number(topScore.toFixed(4)),
      topLecture: chunks[0]?.lectureTitle ?? null,
      latencyMs,
    });
  }

  const positives = cases.filter((c) => c.shouldBeCovered);
  const negatives = cases.filter((c) => !c.shouldBeCovered);
  const avg = (list, fn) => (list.length ? list.reduce((s, c) => s + fn(c), 0) / list.length : 0);

  const metrics = {
    hitRate: avg(positives, (c) => (c.hit ? 1 : 0)),
    mrr: avg(positives, (c) => c.reciprocalRank),
    coverageAccuracy: avg(cases, (c) => (c.coverageCorrect ? 1 : 0)),
    // Covered questions wrongly told "not covered" (tutor ignores good notes)
    falseNotCovered: positives.filter((c) => !c.predictedCovered).length,
    // Uncovered questions wrongly given notes (risk of off-topic, made-up grounding)
    falseCovered: negatives.filter((c) => c.predictedCovered).length,
    avgLatencyMs: Math.round(avg(cases, (c) => c.latencyMs)),
    // Score gap between the weakest covered question and the strongest uncovered one
    minPositiveScore: Math.min(...positives.map((c) => c.topScore)),
    maxNegativeScore: Math.max(...negatives.map((c) => c.topScore)),
  };

  const passed =
    metrics.hitRate >= TARGETS.hitRate &&
    metrics.mrr >= TARGETS.mrr &&
    metrics.coverageAccuracy >= TARGETS.coverageAccuracy;

  return {
    type: "retrieval",
    runAt: new Date().toISOString(),
    config: { embedModel: EMBED_MODEL, k: K, threshold: MIN_RELEVANCE_SCORE, chunkWords: CHUNK_WORDS, overlapWords: OVERLAP_WORDS },
    dataset: { total: cases.length, positives: positives.length, negatives: negatives.length },
    targets: TARGETS,
    metrics,
    passed,
    cases,
  };
}

function printReport(report) {
  const pct = (n) => `${(n * 100).toFixed(0)}%`;
  console.log("\nRETRIEVAL EVAL — per question");
  for (const c of report.cases) {
    const ok = c.coverageCorrect && c.hit !== false;
    const detail = c.shouldBeCovered
      ? `expected "${c.expectedLecture}", rank ${c.rank || "miss"}`
      : "expected NOT covered";
    console.log(`${ok ? "✅" : "❌"} [${c.topScore.toFixed(3)}] ${c.question}\n      ${detail}; top: ${c.topLecture}`);
  }
  const m = report.metrics;
  const t = report.targets;
  console.log("\nSUMMARY");
  console.log(`  Hit rate @${report.config.k}:     ${pct(m.hitRate)}  (target ${pct(t.hitRate)})`);
  console.log(`  MRR:              ${m.mrr.toFixed(2)}  (target ${t.mrr})`);
  console.log(`  Coverage acc.:    ${pct(m.coverageAccuracy)}  (target ${pct(t.coverageAccuracy)})`);
  console.log(`  False "covered":  ${m.falseCovered}   False "not covered": ${m.falseNotCovered}`);
  console.log(`  Score gap:        weakest covered ${m.minPositiveScore.toFixed(3)} vs strongest uncovered ${m.maxNegativeScore.toFixed(3)} (threshold ${report.config.threshold})`);
  console.log(`  Avg latency:      ${m.avgLatencyMs} ms`);
  console.log(report.passed ? "\n✅ PASSED" : "\n❌ FAILED");
}

async function main() {
  const report = await evaluate();
  printReport(report);
  fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.writeFileSync(path.join(REPORT_DIR, REPORT_NAME), JSON.stringify(report, null, 2));
  console.log(`\nReport saved to eval/reports/${REPORT_NAME}`);
  process.exit(report.passed ? 0 : 1);
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Retrieval eval failed:", err.message);
    process.exit(1);
  });
}

module.exports = { evaluate };
