// RAG helpers. Step R3: split long text into overlapping chunks.
const { qdrant, COLLECTION } = require("./qdrant");
const { embedClient: llm, EMBED_MODEL, QUERY_PREFIX, EMBED_OPTIONS } = require("./llm");
const CHUNK_WORDS = 150; // big enough for a complete idea, small enough for one clear meaning
const OVERLAP_WORDS = 30; // each chunk repeats the end of the previous one, so ideas aren't cut in half
// Best chunk must score at least this to count as "the notes cover the question".
// Single source of truth: used by the tutor and by the evaluation scripts.
// Tuned with scripts/eval-rag.js: 0.82 → 82% coverage accuracy, 0.80 → 91% (best; one error each way).
const MIN_RELEVANCE_SCORE = Number(process.env.RAG_MIN_SCORE) || 0.8;

function chunkText(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];
  const step = CHUNK_WORDS - OVERLAP_WORDS;

  for (let start = 0; start < words.length; start += step) {
    const piece = words.slice(start, start + CHUNK_WORDS).join(" ");
    chunks.push(piece);
    // This chunk reached the end of the text: stop, or we'd add a tiny chunk of pure overlap
    if (start + CHUNK_WORDS >= words.length) break;
  }

  return chunks;
}

async function searchChunks(question, courseId, k = 4) {
  const response = await llm.embeddings.create({
    model: EMBED_MODEL,
    input: `${QUERY_PREFIX}${question}`,
    ...EMBED_OPTIONS,
  });
  const queryVector = response.data[0].embedding;

  const result = await qdrant.query(COLLECTION, {
    query: queryVector,
    filter: { must: [{ key: "courseId", match: { value: courseId } }] },
    limit: k,
    with_payload: ["lectureTitle", "text"],
  });

  return result.points.map((point) => ({
    // Qdrant returns raw cosine. Use Elasticsearch's scale, (1 + cosine) / 2, so cutoffs stay comparable.
    score: (1 + point.score) / 2,
    lectureTitle: point.payload.lectureTitle,
    text: point.payload.text,
  }));
}

module.exports = { chunkText, searchChunks, CHUNK_WORDS, OVERLAP_WORDS, MIN_RELEVANCE_SCORE };
