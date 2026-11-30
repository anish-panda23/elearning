const { QdrantClient } = require("@qdrant/js-client-rest");

// Vector database for RAG. Each point = an embedding plus its note text and course ID.
const COLLECTION = "course_chunks";
const qdrant = new QdrantClient({
  url: process.env.QDRANT_URL || "http://localhost:6333",
});

module.exports = { qdrant, COLLECTION };
