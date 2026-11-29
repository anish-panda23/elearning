// Shows how one notes file is split into overlapping chunks
const fs = require("fs");
const path = require("path");
const { chunkText } = require("../helpers/rag");

const file = path.join(
  __dirname,
  "../rag-docs/6ab4b90496c7329cc87966a2/02-building-express-rest-apis.md"
);
const text = fs.readFileSync(file, "utf8");
const chunks = chunkText(text);

console.log(`Total words: ${text.split(/\s+/).filter(Boolean).length}`);
console.log(`Chunks: ${chunks.length}\n`);

chunks.forEach((chunk, i) => {
  const words = chunk.split(" ");
  console.log(`--- Chunk ${i} (${words.length} words) ---`);
  console.log(`starts: ${words.slice(0, 8).join(" ")} ...`);
  console.log(`ends:   ... ${words.slice(-8).join(" ")}\n`);
});
