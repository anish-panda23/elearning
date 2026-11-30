# Elearn Adda – Full-Stack E-Learning Platform with an AI Tutor

A full-stack e-learning platform for students, instructors and admins: course creation, a faceted course catalog, Stripe and PayPal payments, progress tracking, certificates, a job board, and an **AI tutor that answers from the course's own notes using RAG** — with an **evaluation suite and CI quality gate** to measure and protect answer quality.

---

## Highlights

- **AI tutor with RAG** — lecture notes are chunked, embedded and stored as vectors in Qdrant. On course pages, each question runs a course-filtered vector search; the tutor is instructed to answer only from the course details and retrieved notes, and low-scoring questions get a fixed "not covered" reply.
- **Groq + Gemini** — Groq (`openai/gpt-oss-20b`) writes the answers and Gemini (`gemini-embedding-001`, 768 dimensions) creates the embeddings. Both use OpenAI-compatible APIs. A new embedding model needs new vectors and a new cutoff, and may need code changes.
- **LLMOps: evaluation + quality gate** — a labelled question set, retrieval metrics (hit rate, MRR, coverage accuracy), LLM-as-judge answer grading, and a GitHub Actions workflow that fails when retrieval quality drops.
- **Payments** — Stripe Checkout and PayPal, with signed webhooks and idempotent order finalization (demo mode when no keys are set).
- **Faceted catalog** — filter counts, price ranges, sorting, debounced search, and filters kept in the URL so views are shareable.
- **Admin dashboard**, **email notifications** (BullMQ), **2FA**, **certificates** and a **job board**.
- **Tested and containerized** — Jest + Vitest suites, Dockerfiles, nginx and Docker Compose.

---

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
- **Safety** — JWT-protected `/ai` routes, per-user rate limiting, input limits, and clear messages when course search or the chat model is unavailable.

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

---

## Core Features

### Students
- Browse a faceted catalog: category, level, price and language filters with live counts; sort by popularity, rating, newest, price or best match
- Shareable filtered views (filters live in the URL), debounced search, mobile filter drawer
- Pay with card (Stripe) or PayPal; track lecture progress; earn and verify certificates
- Ask the AI tutor on any course page; take AI-generated quizzes per lecture

### Instructors
- Create and edit courses, curriculum and pricing; upload media to Cloudinary
- Email notification on every new enrollment

### Admins
- Overview of users, revenue and enrollments; manage user roles
- First admin created with `npm run make-admin -- you@example.com`

### Platform
- JWT access + refresh tokens, Google sign-in, TOTP two-factor authentication
- Welcome, receipt, sale and certificate emails through a BullMQ queue
- Elasticsearch search with MongoDB fallback; Redis caching
- WhatsApp notifications with an AI auto-reply
- Job board with certificate-based eligibility

---

## Tech Stack

| Area | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Radix UI, React Router, react-markdown, Vitest |
| Backend | Node.js, Express, MongoDB, Mongoose, Jest, Supertest |
| AI / LLM | Groq (`openai/gpt-oss-20b`), Gemini (`gemini-embedding-001`), OpenAI SDK (OpenAI-compatible API), Server-Sent Events |
| Search & RAG | Qdrant (vector search), Elasticsearch 8 (course catalog), Redis |
| LLMOps | Labelled eval dataset, retrieval metrics, LLM-as-judge, GitHub Actions quality gate |
| Jobs & email | BullMQ, Nodemailer |
| Payments | Stripe Checkout, PayPal |
| Auth & security | JWT, bcrypt, Google OAuth, Speakeasy (2FA), helmet, rate limiting |
| DevOps | Docker, Docker Compose, nginx, GitHub Actions |

---

## Folder Structure

```bash
elearning/
├── .github/workflows/
│   └── rag-eval.yml          # RAG quality gate (retrieval evaluation in CI)
├── client/                   # React frontend (Vite)
│   └── src/
│       ├── components/       # incl. AICourseAssistantWidget, catalog filters, admin views
│       ├── pages/            # student, instructor and admin pages
│       └── lib/              # catalog URL params, category styles
├── server/                   # Express API
│   ├── controllers/          # incl. ai-controller (chat, quiz, smart search)
│   ├── helpers/
│   │   ├── llm.js            # Groq chat client + Gemini embedding client
│   │   ├── qdrant.js         # Qdrant vector database client
│   │   ├── rag.js            # chunking, vector search, relevance threshold
│   │   └── tutor.js          # prompt builder shared by chat and evals
│   ├── rag-docs/<courseId>/  # lecture notes used by RAG
│   ├── eval/                 # dataset + evaluation reports
│   ├── scripts/              # create-rag-index, ingest-rag, eval-rag, eval-answers, make-admin
│   └── tests/
└── docker-compose.yml        # Redis, Elasticsearch, Qdrant, server, client
```

---

## Environment Variables

Copy `server/.env.example` to `server/.env` and fill in what you use. Main groups:

```bash
# Core
PORT=5001
MONGO_URI=mongodb://127.0.0.1:27017/elearning
CLIENT_URL=http://localhost:5173
JWT_SECRET=...
JWT_REFRESH_SECRET=...

# Search and queues
ELASTICSEARCH_NODE=http://localhost:9200
REDIS_HOST=localhost
REDIS_PORT=6379

# Chat model (any OpenAI-compatible API, such as Groq)
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=
LLM_MODEL=openai/gpt-oss-20b

# Embeddings (Gemini). The index needs 768 dimensions.
EMBED_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
EMBED_API_KEY=
LLM_EMBED_MODEL=gemini-embedding-001
QDRANT_URL=http://localhost:6333
RAG_MIN_SCORE=0.794

# Payments (empty = demo mode)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
PAYPAL_CLIENT_ID=
PAYPAL_SECRET_ID=

# Email (empty = logged to the console)
SMTP_HOST=
SMTP_USER=
SMTP_PASS=
MAIL_FROM=
```

Never commit `.env` files; they are git-ignored.

---

## Setup and Run

```bash
# 1. Install
git clone <repository-url> && cd elearning
cd server && npm install && cd ../client && npm install && cd ..

# 2. Infrastructure (Redis, Elasticsearch and Qdrant)
docker compose up -d redis elasticsearch qdrant

# 3. Copy server/.env.example to server/.env, then add your settings and API keys

# 4. Build the RAG index from the course notes
cd server
npm run rag:index
npm run rag:ingest

# 5. Run the app
npm run dev                    # API on http://localhost:5001
cd ../client && npm run dev    # app on http://localhost:5173
```

To run everything in containers instead: `docker compose up -d --build` (app on http://localhost:8080).

### Tests and evaluation

```bash
cd server && npm test              # API tests (Jest)
cd client && npx vitest run        # UI tests (Vitest)
cd server && npm run eval:retrieval   # RAG retrieval metrics (fast)
cd server && npm run eval:answers     # answer quality with LLM-as-judge (uses API quota)
```

---

## Challenges Solved

- **Keeping answers tied to course notes** — vector search always returns results, so code checks a relevance cutoff first. The cutoff is tuned separately for each embedding model (0.794 for Gemini with Qdrant).
- **One source of truth for prompts** — chat and evaluations share the same prompt builder, so evaluations test production behaviour.
- **Streaming reliability** — SSE messages split across network chunks were silently dropped; fixed with a buffered parser.
- **Docker networking to a host model** — in the earlier Ollama setup, containers reached Ollama through `host.docker.internal`, with `host-gateway` for Linux.
- **Search correctness** — Elasticsearch results were capped at 10 and sort was ignored; fixed, with disjunctive facet counts.
- **Privacy** — the public course list exposed enrolled students' names and emails; now it returns only a count.
- **Payment safety** — Stripe webhooks are verified against the raw body and order finalization is idempotent.

---

## Resume Summary

Built a full-stack e-learning platform (React, Node.js, Express, MongoDB, Docker) with an **AI tutor using retrieval-augmented generation**: lecture notes are chunked, embedded with Gemini and stored as vectors in **Qdrant**; questions run a course-filtered **kNN search** and a Groq-hosted LLM (`openai/gpt-oss-20b`) is instructed to answer from the retrieved notes, streamed over SSE. Added a **retrieval evaluation** (labelled dataset, hit rate, MRR and coverage accuracy) that runs in **GitHub Actions**; compared cutoffs after moving to Gemini, reaching 95% coverage accuracy on 22 tuning questions, then using 20 new questions to find the real gap (80%). Also integrated Stripe and PayPal payments, a faceted catalog, an admin dashboard, queued email notifications and 2FA.

**Skills:** RAG, Qdrant, vector search, embeddings, prompt engineering, LLM evaluation, LLM-as-judge, CI quality gates, React, Node.js, Express, MongoDB, Elasticsearch, Redis, BullMQ, Stripe, Docker, GitHub Actions.

---

## Roadmap

- **LLM observability** — trace each AI call (latency, tokens, retrieval scores) with Langfuse or Prometheus + Grafana
- **User feedback loop** — 👍/👎 on answers, with poor answers added to the evaluation set
- **Semantic cache** in Redis for repeated questions
- **Source citations** under answers ("Based on: Lecture 2")
- **Lecture notes in the course builder** with automatic re-ingestion, and Whisper transcripts from videos
- **Cloud deployment** on Kubernetes (EKS), using Groq and Gemini
