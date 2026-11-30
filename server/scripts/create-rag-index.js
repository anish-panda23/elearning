require("dotenv").config();
const { qdrant, COLLECTION } = require("../helpers/qdrant");

async function main() {
  const { exists } = await qdrant.collectionExists(COLLECTION);
  if (!exists) {
    await qdrant.createCollection(COLLECTION, {
      vectors: { size: 768, distance: "Cosine" },
    });
  }

  // Helps Qdrant filter by course
  await qdrant.createPayloadIndex(COLLECTION, {
    field_name: "courseId",
    field_schema: "keyword",
    wait: true,
  });

  console.log(`Collection "${COLLECTION}" is ready.`);
}

main().catch((err) => {
  console.error("Failed:", err.message);
  process.exit(1);
});
