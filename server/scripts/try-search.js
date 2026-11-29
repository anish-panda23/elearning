require("dotenv").config();
const { searchChunks } = require("../helpers/rag");

const MERN_COURSE = "6ab4b90496c7329cc87966a2";

async function main() {
  const question = process.argv[2] || "how do I handle errors in express?";
  console.log(`Question: ${question}\n`);

  const results = await searchChunks(question, MERN_COURSE);

  results.forEach((r, i) => {
    console.log(`#${i + 1}  score ${r.score.toFixed(3)}  [${r.lectureTitle}]`);
    console.log(`    ${r.text.slice(0, 120)}...\n`);
  });

  process.exit(0);
}

main().catch((err) => {
  console.error("Search failed:", err.message);
  process.exit(1);
});