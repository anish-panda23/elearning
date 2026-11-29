// RAG helpers. Step R3: split long text into overlapping chunks.
const { esClient } = require("./elasticsearch");
const { client: llm, EMBED_MODEL } = require("./llm");
const CHUNK_WORDS = 150; // big enough for a complete idea, small enough for one clear meaning
const OVERLAP_WORDS = 30; // each chunk repeats the end of the previous one, so ideas aren't cut in half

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
const RAG_INDEX = "course_chunks";

async function searchChunks(question, courseId, k = 4) {
  const response = await llm.embeddings.create({
    model: EMBED_MODEL,
    input: `search_query: ${question}`,
  });
  const queryVector = response.data[0].embedding;

  const result = await esClient.search({
    index: RAG_INDEX,
    knn: {
      field: "embedding",
      query_vector: queryVector,
      k,
      num_candidates: 50,
      filter: { term: { courseId } },
    },
    _source: ["lectureTitle", "text", "chunkIndex"],
  });

  return result.hits.hits.map((hit) => ({
    score: hit._score,
    lectureTitle: hit._source.lectureTitle,
    text: hit._source.text,
  }));
}

module.exports = { chunkText, searchChunks, CHUNK_WORDS, OVERLAP_WORDS };
