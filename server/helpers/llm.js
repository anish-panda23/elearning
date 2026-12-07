
const OpenAi = require("openai");

const client = new OpenAi({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY || "ollama",
    // Don't let a stuck provider hold a request open forever
    timeout: Number(process.env.LLM_TIMEOUT_MS) || 60_000,
    maxRetries: 2,
});

const embedClient = new OpenAi({
    baseURL: process.env.EMBED_BASE_URL || process.env.LLM_BASE_URL,
    apiKey: process.env.EMBED_API_KEY || process.env.LLM_API_KEY || "ollama",
    timeout: Number(process.env.EMBED_TIMEOUT_MS) || 15_000,
    maxRetries: 2,
});

const MODEL = process.env.LLM_MODEL || "qwen2.5-coder:7b";
const EMBED_MODEL = process.env.LLM_EMBED_MODEL || "nomic-embed-text";
// Only nomic needs these labels
const isNomic = EMBED_MODEL.startsWith("nomic-embed-text");
const QUERY_PREFIX = isNomic ? "search_query: " : "";
const DOCUMENT_PREFIX = isNomic ? "search_document: " : "";
// Gemini returns 3072 numbers by default, but our index needs 768
const EMBED_OPTIONS = isNomic ? {} : { dimensions: 768 };

module.exports = { client, embedClient, MODEL, EMBED_MODEL, QUERY_PREFIX, DOCUMENT_PREFIX, EMBED_OPTIONS };