require("dotenv").config();
const { client, EMBED_MODEL } = require("../helpers/llm");

// 1 = same meaning, ~0 = unrelated
function cosineSimilarity(a, b) {
  let dot = 0;
  let sizeA = 0;
  let sizeB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    sizeA += a[i] * a[i];
    sizeB += b[i] * b[i];
  }
  return dot / (Math.sqrt(sizeA) * Math.sqrt(sizeB));
}

async function main() {
  const sentences = [
    "How do closures work in JavaScript?",
    "A function that remembers variables from its outer scope",
    "How do I pay for a course with my credit card?",
    "Stripe checkout and payment methods",
  ];

  // Turn every sentence into a vector (a list of numbers) in one request
  const response = await client.embeddings.create({
    model: EMBED_MODEL,
    input: sentences,
  });

  const vectors = response.data.map((item) => item.embedding);

  console.log(`Each sentence became ${vectors[0].length} numbers.\n`);

  // Compare the first sentence (the "question") with all of them
  const question = vectors[0];
  sentences.forEach((sentence, i) => {
    const score = cosineSimilarity(question, vectors[i]);
    console.log(`${score.toFixed(3)}  ${sentence}`);
  });
}

main();
