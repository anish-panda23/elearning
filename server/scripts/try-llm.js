require("dotenv").config();
const { client, MODEL } = require("../helpers/llm");

async function main() {
  const stream = await client.chat.completions.create({
    model: MODEL,
    stream: true,
    messages: [
      { role: "system", content: "You are a friendly programming tutor." },
      { role: "user", content: "Explain JavaScript closures with a code example." },
    ],
  });

  for await (const chunk of stream) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) process.stdout.write(text);
  }

  console.log("\n\n--- done ---");
}

main();