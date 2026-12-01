# AI Tutor: Technical Details

For a short overview, see the [README](../README.md). This page covers how the tutor works, how it is tested, and the full results.

## Key terms

| Term | Meaning |
|---|---|
| **RAG** | Find useful notes first, then use them to answer |
| **Chunk** | A small section of the notes |
| **Embedding** | Numbers that represent the meaning of some text |
| **kNN search** | Finds the embeddings closest to the question's embedding |
| **Cutoff or threshold** | The lowest score that counts as a good match |
| **Hit rate @4** | How often the expected lecture is in the top 4 results |
| **MRR** | Measures how high the expected lecture ranks. The best score is 1.00 |
| **Coverage accuracy** | How often the system correctly decides whether the notes cover a question |
| **Groundedness** | How well an answer stays within the notes |
| **LLM-as-judge** | Using an AI model to grade answers. It can make mistakes, so people still need to check its grades |
| **Holdout questions** | Questions that weren't used to choose the settings |

## AI Tutor and RAG Pipeline

### How it works

```mermaid
flowchart LR
  subgraph Ingest["Ingest (run when notes change)"]
    A[rag-docs/&lt;courseId&gt;/*.md] --> B[chunkText<br/>150 words, 30 overlap]
    B --> C[Gemini embeddings<br/>768-dim vectors]
    C --> D[(Qdrant<br/>course_chunks)]
  end
  subgraph Answer["Answer (every question)"]
    Q[Student question<br/>+ courseId] --> E[Embed question]
    E --> F[kNN search, top 4<br/>filtered by courseId]
    D --> F
    F --> G{best score ≥ 0.794?}
    G -- yes --> H[Answer only from notes]
    G -- no --> I[Fixed reply:<br/>'not covered']
    H --> J[gpt-oss-20b via Groq]
    I --> K
    J --> K[Reply<br/>SSE → React chat]
  end
```

**Ingest** (`npm run rag:ingest`): notes in `server/rag-docs/<courseId>/` are split into overlapping 150-word chunks, embedded with `gemini-embedding-001`, and stored in the Qdrant `course_chunks` collection (768 dimensions, cosine). Each point also stores its course ID, lecture title and text. Re-running ingest replaces a course's chunks.

**Answer**: Gemini embeds the question, and a kNN search returns the 4 closest chunks **from that course only**. Qdrant's cosine score is converted to `(1 + cosine) / 2`, the scale used before. If the best score is below 0.794, the server sends a fixed "not covered" reply without calling Groq. Otherwise, Groq is told to answer only from the course details and notes. If search fails, the student is told the notes are unavailable. Pages without a course still give general answers. Replies are sent over Server-Sent Events, and the chat displays them as markdown.

### AI features
- **Tutor chat** — course-aware, detailed by default and short on request, streamed token by token, cancelled when the student leaves.
- **AI quizzes** — 3 multiple-choice questions per lecture via JSON mode, schema-validated, with a question-bank fallback and caching.
- **Smart search** — the model extracts filters (topic, level, max price) from natural language; MongoDB does the search, so results are always real courses.
- **Safety** — JWT-protected `/ai` routes, per-user rate limiting, and clear messages when course search or the chat model is unavailable.

---

## LLMOps: Evaluation and Quality Gate

The tutor's quality is measured, not guessed. The chat and the evaluations share one prompt builder (`server/helpers/tutor.js`), so what is evaluated is exactly what students get.

| Piece | What it does |
|---|---|
| `server/eval/rag-dataset.json` | 22 labelled questions: 17 covered (many paraphrased, so keyword overlap doesn't help) and 5 not covered (off-topic, plus a question asked in the wrong course) |
| `npm run eval:retrieval` | **Hit rate @4**, **MRR** and **coverage accuracy** of the threshold; saves a JSON report; exit code 1 below target |
| `npm run eval:answers` | Generates real answers and grades them: "not covered" honesty (deterministic check), **key-point recall** and **groundedness (1–5)** via LLM-as-judge; supports an independent judge model through `JUDGE_BASE_URL` / `JUDGE_MODEL` |
| `.github/workflows/rag-eval.yml` | On changes to RAG code, notes or the dataset: starts Qdrant, uses Gemini embeddings, rebuilds the index, runs the retrieval eval and uploads the report |

### Earlier result: nomic-embed-text

The first evaluation found the right lecture every time (an easy check with so few lectures), but the relevance threshold was too strict: 4 covered questions (e.g. *"PUT vs PATCH"*) would have been answered as "not covered". A threshold sweep found the best value:

| Threshold | Hit rate @4 | MRR | Coverage accuracy |
|---|---|---|---|
| 0.82 (before) | 100% | 1.00 | 82% |
| **0.80 (after)** | **100%** | **1.00** | **91%** |

A keyword (BM25) hybrid was also tested and did not separate covered from uncovered questions better, so it was not added. Reports are in `server/eval/reports/`.

### Gemini embeddings with Elasticsearch

| Cutoff | Hit rate @4 | MRR | Coverage accuracy |
|---|---|---|---|
| 0.80 | 100% | 1.00 | 91% (20 of 22) |
| **0.792** | **100%** | **1.00** | **95% (21 of 22)** |

### Current result: Gemini embeddings with Qdrant

Moving to Qdrant didn't change any of the 22 decisions or rankings. Scores moved by up to 0.0028, which left one off-topic question only 0.0003 below the old cutoff. The cutoff is now **0.794**, near the middle of the new gap (0.7917 to 0.7969). The results are still a 100% hit rate, 1.00 MRR and 95% coverage accuracy (21 of 22).

The cutoff was chosen using these same 22 questions, so 95% was too optimistic. See the result for new questions below. The GitHub check tests Gemini and Qdrant search, but not Groq's answers.

### Holdout result: new questions

A separate set of 20 questions (12 covered, 8 not covered) was tested without changing the cutoff. **It missed the 85% coverage target.**

| Measure | Result |
|---|---|
| Coverage accuracy | **80% (16 of 20)** |
| Off-topic questions accepted | 0 of 8 |
| Covered questions refused | 4 of 12 |

The tutor is too strict: one off-topic question scored higher than all 4 refused questions, so changing the cutoff alone can't fix this. Smaller chunks are the next thing to test.

Hit rate was 100% and MRR was 1.00, but both only check whether the right lecture was found. Two of the three courses have just one lecture, so these scores say little about search quality. The questions were written with AI help by authors who knew the notes and earlier results, so this isn't a fully independent test. Run it with `node scripts/eval-rag.js --holdout` from the `server` folder.
