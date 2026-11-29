# Elearn Adda – Full-Stack E-Learning Platform with an AI Tutor

A full-stack e-learning platform for students, instructors and admins: course creation, a faceted course catalog, Stripe and PayPal payments, progress tracking, certificates, a job board, and an **AI tutor that answers from the course's own notes using RAG** — with an **evaluation suite and CI quality gate** to measure and protect answer quality.

---

## Highlights

- **AI tutor with RAG** — lecture notes are chunked, embedded and stored as vectors in Elasticsearch; each question runs a course-filtered vector search and the tutor answers from the retrieved notes, or says the topic isn't covered.
- **Self-hosted LLM** — runs locally on Ollama (Qwen2.5-Coder 7B + nomic-embed-text) through an OpenAI-compatible client, so the provider (Ollama, Groq, OpenAI) changes through `.env` only.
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
    B --> C[nomic-embed-text<br/>768-dim vectors]
    C --> D[(Elasticsearch<br/>course_chunks)]
  end
  subgraph Answer["Answer (every question)"]
    Q[Student question<br/>+ courseId] --> E[Embed question]
    E --> F[kNN search, top 4<br/>filtered by courseId]
    D --> F
    F --> G{best score ≥ 0.80?}
    G -- yes --> H[Add notes to prompt]
    G -- no --> I[Tell tutor: say<br/>'not covered']
    H --> J[Qwen2.5-Coder via Ollama]
    I --> J
    J --> K[Streamed answer<br/>SSE → React chat]
  end
```

**Ingest** (`npm run rag:ingest`): notes in `server/rag-docs/<courseId>/` are split into overlapping 150-word chunks, embedded with `nomic-embed-text` (`search_document:` prefix) and bulk-stored in the `course_chunks` index (`dense_vector`, 768 dims, cosine, HNSW). Re-running replaces a course's chunks, so there are no duplicates.

**Answer**: the question is embedded (`search_query:` prefix) and a kNN search returns the 4 closest chunks **from that course only**. Because search always returns something, a **relevance threshold** decides in code whether the notes really cover the question; if not, the tutor is told to say so instead of improvising from unrelated notes. The answer streams to the chat over Server-Sent Events and renders as markdown.

### AI features
- **Tutor chat** — course-aware, detailed by default and short on request, streamed token by token, cancelled when the student leaves.
- **AI quizzes** — 3 multiple-choice questions per lecture via JSON mode, schema-validated, with a question-bank fallback and caching.
- **Smart search** — the model extracts filters (topic, level, max price) from natural language; MongoDB does the search, so results are always real courses.
- **Safety** — JWT-protected `/ai` routes, per-user rate limiting, input limits, and graceful fallbacks when Elasticsearch or the model is unavailable.

---

## LLMOps: Evaluation and Quality Gate

The tutor's quality is measured, not guessed. The chat and the evaluations share one prompt builder (`server/helpers/tutor.js`), so what is evaluated is exactly what students get.

| Piece | What it does |
|---|---|
| `server/eval/rag-dataset.json` | 22 labelled questions: 17 covered (many paraphrased, so keyword overlap doesn't help) and 5 not covered (off-topic, plus a question asked in the wrong course) |
| `npm run eval:retrieval` | **Hit rate @4**, **MRR** and **coverage accuracy** of the threshold; saves a JSON report; exit code 1 below target |
| `npm run eval:answers` | Generates real answers and grades them: "not covered" honesty (deterministic check), **key-point recall** and **groundedness (1–5)** via LLM-as-judge; supports an independent judge model through `JUDGE_BASE_URL` / `JUDGE_MODEL` |
| `.github/workflows/rag-eval.yml` | On changes to RAG code, notes or the dataset: starts Elasticsearch and Ollama, rebuilds the index, runs the retrieval eval and uploads the report |

### Result: threshold tuning from data

The first evaluation showed retrieval was perfect but the relevance threshold was too strict: 4 covered questions (e.g. *"PUT vs PATCH"*) would have been answered as "not covered". A threshold sweep found the best value:

| Threshold | Hit rate @4 | MRR | Coverage accuracy |
|---|---|---|---|
| 0.82 (before) | 100% | 1.00 | 82% |
| **0.80 (after)** | **100%** | **1.00** | **91%** |

A keyword (BM25) hybrid was also tested and did not separate covered from uncovered questions better, so it was not added. Reports are in `server/eval/reports/`.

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
| AI / LLM | Ollama, Qwen2.5-Coder 7B, nomic-embed-text, OpenAI SDK (OpenAI-compatible API), Server-Sent Events |
| Search & RAG | Elasticsearch 8 (`dense_vector`, kNN, BM25), Redis |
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
│   │   ├── llm.js            # OpenAI-compatible client (Ollama / Groq / OpenAI)
│   │   ├── rag.js            # chunking, vector search, relevance threshold
│   │   └── tutor.js          # prompt builder shared by chat and evals
│   ├── rag-docs/<courseId>/  # lecture notes used by RAG
│   ├── eval/                 # dataset + evaluation reports
│   ├── scripts/              # create-rag-index, ingest-rag, eval-rag, eval-answers, make-admin
│   └── tests/
└── docker-compose.yml        # Redis, Elasticsearch, server, client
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

# AI tutor (any OpenAI-compatible API)
LLM_BASE_URL=http://localhost:11434/v1   # Ollama; from Docker use http://host.docker.internal:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=qwen2.5-coder:7b
LLM_EMBED_MODEL=nomic-embed-text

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

# 2. Infrastructure (Redis + Elasticsearch)
docker compose up -d redis elasticsearch

# 3. Local AI models (install Ollama from ollama.com first)
ollama pull qwen2.5-coder:7b
ollama pull nomic-embed-text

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
cd server && npm run eval:answers     # answer quality with LLM-as-judge (slow on CPU)
```

---

## Challenges Solved

- **Grounded answers without hallucinated grounding** — vector search always returns results, so a tuned relevance threshold decides in code when notes are relevant; tuned from 0.82 to 0.80 with an evaluation sweep.
- **One source of truth for prompts** — chat and evaluations share the same prompt builder, so evaluations test production behaviour.
- **Streaming reliability** — SSE messages split across network chunks were silently dropped; fixed with a buffered parser.
- **Docker networking to a host model** — containers reach Ollama through `host.docker.internal`, with `host-gateway` for Linux.
- **Search correctness** — Elasticsearch results were capped at 10 and sort was ignored; fixed, with disjunctive facet counts.
- **Privacy** — the public course list exposed enrolled students' names and emails; now it returns only a count.
- **Payment safety** — Stripe webhooks are verified against the raw body and order finalization is idempotent.

---

## Resume Summary

Built a full-stack e-learning platform (React, Node.js, Express, MongoDB, Docker) with an **AI tutor using retrieval-augmented generation**: lecture notes are chunked, embedded with nomic-embed-text and stored as dense vectors in **Elasticsearch**; questions run a course-filtered **kNN search** and a self-hosted LLM (**Ollama, Qwen2.5-Coder**) answers from the retrieved notes, streamed over SSE. Added an **LLM evaluation suite** (labelled dataset, hit rate / MRR / coverage accuracy, LLM-as-judge) running as a **GitHub Actions quality gate**, which drove a threshold change that raised coverage accuracy from 82% to 91%. Also integrated Stripe and PayPal payments, a faceted catalog, an admin dashboard, queued email notifications and 2FA.

**Skills:** RAG, vector search, embeddings, prompt engineering, LLM evaluation, LLM-as-judge, CI quality gates, React, Node.js, Express, MongoDB, Elasticsearch, Redis, BullMQ, Stripe, Docker, GitHub Actions.

---

## Roadmap

- **LLM observability** — trace each AI call (latency, tokens, retrieval scores) with Langfuse or Prometheus + Grafana
- **User feedback loop** — 👍/👎 on answers, with poor answers added to the evaluation set
- **Semantic cache** in Redis for repeated questions
- **Source citations** under answers ("Based on: Lecture 2")
- **Lecture notes in the course builder** with automatic re-ingestion, and Whisper transcripts from videos
- **Cloud deployment** on Kubernetes (EKS), with a hosted model provider for fast inference
