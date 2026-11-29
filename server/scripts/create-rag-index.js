require("dotenv").config();
const { Client}= require("@elastic/elasticsearch");

const es = new Client({ node: process.env.ELASTICSEARCH_NODE || "http://localhost:9200" });
const INDEX = "course_chunks";


async function main(){
    const exists = await es.indices.exists({ index: INDEX});
    if(exists){
        console.log(`Index "${INDEX}" already exists. Delete it first if you want to recreate it.`);
        return;
    }

    await es.indices.create({
        index: INDEX,
        mappings:{
            properties:{
                courseId:{ type: "keyword"},
                lectureTitle:{ type:"text"},
                text: { type: "text" },
                chunkIndex: { type: "integer" },
                embedding: {
                  type: "dense_vector",
                  dims: 768,
                  index: true,
                  similarity: "cosine",

        },

            },
        }
    });
    console.log(`Created index "${INDEX}".`);
}
main().catch((err) => {
  console.error("Failed:", err.message);
  process.exit(1);
});
