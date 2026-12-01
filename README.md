# Elearn Adda – Full-Stack E-Learning Platform with an AI Tutor

A full-stack e-learning platform for students, instructors and admins: course creation, a faceted course catalog, Stripe and PayPal payments, progress tracking, certificates, a job board, and an **AI tutor that uses each course's own notes**.

---

## Documentation

| I want to... | Read |
|---|---|
| **Run the app or fix a setup problem** | [Setup Guide](docs/SETUP.md) |
| **See how the parts work together** | [Architecture](docs/ARCHITECTURE.md) |
| **Understand the AI design and test results** | [AI Tutor: Technical Details](docs/AI-TUTOR.md) |

---

## Highlights

- **AI tutor** — uses the course's notes on course pages and says when they don't cover a question.
- **AI testing** — checks note search and answers. GitHub Actions runs the search test when related files change.
- **AI monitoring (in progress)** — records speed, errors, token use and refusals without adding questions or answers to the metrics.
- **Payments** — Stripe Checkout and PayPal, with signed webhooks and idempotent order finalization (demo mode when no keys are set).
- **Faceted catalog** — filter counts, price ranges, sorting, debounced search, and filters kept in the URL so views are shareable.
- **Admin dashboard**, **email notifications** (BullMQ), **2FA**, **certificates** and a **job board**.
- **Tested and containerized** — Jest + Vitest suites, Dockerfiles, nginx and Docker Compose.

---

## How the App Fits Together

```mermaid
flowchart LR
  U[Browser<br/>React app] <--> S[Express server]
  S --> M[(MongoDB<br/>main data)]
  S --> R[(Redis<br/>cache and jobs)]
  S --> E[(Elasticsearch<br/>course search)]
  S --> Q[(Qdrant<br/>AI note search)]
  S --> A[Groq and Gemini<br/>AI services]
  S --> P[Stripe and PayPal<br/>payments]
```

React shows the pages, and Express handles the requests. Each database or service has its own job. See [Architecture](docs/ARCHITECTURE.md) for more.

---

## The AI Tutor in Simple Words

### The goal

Students often get stuck partway through a lesson. The goal is an AI tutor that **answers questions using that course's own notes** and **says so when the notes don't cover something**, instead of guessing.

Building the chat is only the first step. The project also needs a way to **test the answers, spot problems and keep improving the tutor**. That part is called **LLMOps**.

### How it works

```mermaid
flowchart LR
  A[Student asks<br/>a question] --> B[Search this<br/>course's notes]
  B --> C{Good match?}
  C -- Yes --> D[AI answers<br/>from the notes]
  C -- No --> E[Say it isn't covered]
```

This method is called **RAG** (retrieval-augmented generation): **find the right notes first, then answer from them**. It doesn't train the AI model. This applies on course pages; on other pages, the chat gives general answers.

| Tool | What it does |
|---|---|
| **Gemini** | Turns notes and questions into numbers that represent their meaning |
| **Qdrant** | Stores those numbers and finds the closest notes |
| **Groq** | Runs the AI model that writes the answer |

The AI can also create quizzes and understand course searches such as "cheap Python course for beginners".

### Where the project is now

| Step | Question it answers | Status |
|---|---|---|
| **1. Build** | Can the tutor answer from course notes? | ✅ Working |
| **2. Test** | Does it find the right notes and give good answers? | ✅ Tests built; improvements needed |
| **3. Check changes** | Did a change make search worse? | ✅ GitHub Actions runs the search test when related files change |
| **4. Monitor** | Is it slow, failing or refusing too many questions? | 🟡 Data is recorded; the dashboard and alerts are in progress |
| **5. Get feedback** | Do students find the answers helpful? | ⬜ Planned: 👍/👎 buttons |
| **6. Improve** | Can real problems become new tests? | ⬜ Planned as a regular process |

### What the tests showed

This test checks whether the system correctly decides if a question is **covered by the notes**. It doesn't check the written answer.

| Test | Correct decisions |
|---|---|
| 22 questions used to choose the settings | 95% (21 of 22) |
| **20 new questions** | **80% (16 of 20), below the 85% target** |

- **What works:** it refused all 8 new questions that the notes didn't cover.
- **What needs fixing:** it also refused **4 of the 12** questions that the notes did cover.
- **Answer quality:** the AI-graded test passed, but reading the answers found a mistake the AI grader had missed. The prompt was improved, and people still need to check the answers. This test hasn't been run again since the move to Qdrant.

These are small tests. AI helped write the new questions, and their authors knew the notes, so the results are useful but not final.

### What's next

1. **Finish monitoring:** show speed, errors, token use and refusals in Grafana, with alerts in Prometheus.
2. **Reduce wrong refusals:** test smaller sections of notes, then check the result with new questions.
3. **Add student feedback:** add 👍/👎 buttons and review answers that didn't help. Questions and answers will be saved only if the student agrees.
4. **Keep improving:** turn those problems into new tests, with personal details removed.

See [AI Tutor: Technical Details](docs/AI-TUTOR.md) for the full design and results.

---

## Quick Start with Docker

You need Git, Node.js 22 or newer, Docker Desktop and a MongoDB database. The AI features also need Groq and Gemini API keys.

1. Download the project:
   ```bash
   git clone https://github.com/anish-panda23/elearning.git
   cd elearning
   ```
2. Create the settings files by following [step 2 of the setup guide](docs/SETUP.md#2-add-your-settings).
3. Start the app:
   ```bash
   docker compose up -d --build redis elasticsearch qdrant server client
   ```
4. Add the AI notes:
   ```bash
   cd server
   npm ci
   npm run rag:index
   npm run rag:ingest
   ```
5. Open **http://localhost:8080**.

The included notes use course IDs from the original database. **If you use a new database, [add notes for your own courses](docs/SETUP.md#if-you-use-a-new-database).** The [setup guide](docs/SETUP.md) also covers development, Google login, tests and common problems.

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
| LLMOps | Search and answer tests, AI grading, GitHub Actions, Prometheus metrics (dashboard in progress) |
| Jobs & email | BullMQ, Nodemailer |
| Payments | Stripe Checkout, PayPal |
| Auth & security | JWT, bcrypt, Google OAuth, Speakeasy (2FA), helmet, rate limiting |
| DevOps | Docker, Docker Compose, nginx, GitHub Actions |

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

## Roadmap

- **Monitoring** — finish the Prometheus and Grafana dashboard and alerts
- **User feedback loop** — 👍/👎 on answers, with poor answers added to the evaluation set
- **Semantic cache** in Redis for repeated questions
- **Source citations** under answers ("Based on: Lecture 2")
- **Lecture notes in the course builder** with automatic re-ingestion, and Whisper transcripts from videos
- **Cloud deployment** on Kubernetes (EKS), using Groq and Gemini
