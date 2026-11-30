require("dotenv").config();
const fs= require("fs");
const path = require("path");
const { Client }= require("@elastic/elasticsearch");
const { embedClient: llm, EMBED_MODEL, DOCUMENT_PREFIX, EMBED_OPTIONS } = require("../helpers/llm");
const { chunkText } = require("../helpers/rag");

const es = new Client({ node: process.env.ELASTICSEARCH_NODE || "http://localhost:9200" });
const INDEX = "course_chunks";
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

  const operations = chunks.flatMap((chunk, i) => [
    { index: { _index: INDEX } },
    {
      courseId,
      lectureTitle,
      chunkIndex: i,
      text: chunk,
      embedding: response.data[i].embedding,
    },
  ]);

  const result = await es.bulk({ operations });
  if (result.errors) throw new Error(`Some chunks failed to save in ${fileName}`);

  console.log(`  ✓ ${lectureTitle}: ${chunks.length} chunks`);
  return chunks.length;
}


async function ingestCourse(courseId) {
  console.log(`\nCourse ${courseId}`);

  await es.deleteByQuery({
    index: INDEX,
    query: { term: { courseId } },
    refresh: true,
  });

  const courseDir = path.join(DOCS_DIR, courseId);
  const files = fs.readdirSync(courseDir).filter((f) => f.endsWith(".md")).sort();

  let total = 0;
  for (const fileName of files) {
    total += await ingestFile(courseId, path.join(courseDir, fileName), fileName);
  }
  return total;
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

  await es.indices.refresh({ index: INDEX });
  console.log(`\nDone: ${total} chunks from ${courseIds.length} courses.`);
}

main().catch((err) => {
  console.error("Ingest failed:", err.message);
  process.exit(1);
});
