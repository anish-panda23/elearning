
const OpenAi = require("openai");

const client = new OpenAi({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY || "ollama", 
});

const MODEL = process.env.LLM_MODEL || "qwen2.5-coder:7b";
const EMBED_MODEL = process.env.LLM_EMBED_MODEL || "nomic-embed-text";

module.exports = { client, MODEL, EMBED_MODEL };