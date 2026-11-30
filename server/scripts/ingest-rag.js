require("dotenv").config();
const fs= require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const { qdrant, COLLECTION } = require("../helpers/qdrant");
const { embedClient: llm, EMBED_MODEL, DOCUMENT_PREFIX, EMBED_OPTIONS } = require("../helpers/llm");
const { chunkText } = require("../helpers/rag");

const DOCS_DIR = path.join(__dirname, "../rag-docs");

function titleFromFileName(fileName){
    return fileName
       .replace(/\.md$/,"")
       .replace(/^\d+-/, "")
       .replace(/-/g, " ");
}

async function ingestFile(courseId, filePath, fileName) {
  const text = fs.readFileSync(filePath, "utf8");
  const lectureTitle = titleFromFileName(fileName);
  const chunks = chunkText(text);

    const response = await llm.embeddings.create({
    model: EMBED_MODEL,
    input: chunks.map((chunk) => `${DOCUMENT_PREFIX}${chunk}`),
    ...EMBED_OPTIONS,
  });

  console.log(`  ✓ ${lectureTitle}: ${chunks.length} chunks embedded`);
  return chunks.map((text, i) => ({
    id: randomUUID(),
    vector: response.data[i].embedding,
    payload: { courseId, lectureTitle, chunkIndex: i, text },
  }));
}

async function ingestCourse(courseId) {
  console.log(`
Course ${courseId}`);
  const courseDir = path.join(DOCS_DIR, courseId);
  const files = fs.readdirSync(courseDir).filter((f) => f.endsWith(".md")).sort();

  // Create all the new embeddings before deleting the old ones
  const points = [];
  for (const fileName of files) {
    points.push(...(await ingestFile(courseId, path.join(courseDir, fileName), fileName)));
  }

  await qdrant.delete(COLLECTION, {
    wait: true,
    filter: { must: [{ key: "courseId", match: { value: courseId } }] },
  });
  if (points.length) await qdrant.upsert(COLLECTION, { wait: true, points });

  return points.length;
}

async function main() {
  const courseIds = fs
    .readdirSync(DOCS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  let total = 0;
  for (const courseId of courseIds) {
    total += await ingestCourse(courseId);
  }

  console.log(`\nDone: ${total} chunks from ${courseIds.length} courses.`);
}

main().catch((err) => {
  console.error("Ingest failed:", err.message);
  process.exit(1);
});
