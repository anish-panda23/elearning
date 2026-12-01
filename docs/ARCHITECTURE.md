# Architecture

This page explains how the parts of Elearn Adda work together. For a short overview, see the [README](../README.md).

## The whole app

```mermaid
flowchart LR
  U[Browser<br/>React app] -->|API requests| S[Express server]
  S -->|AI replies<br/>and live updates| U
  S --> M[(MongoDB)]
  S --> R[(Redis)]
  S --> E[(Elasticsearch)]
  S --> Q[(Qdrant)]
  S --> G[Groq]
  S --> I[Gemini]
  S --> P[Stripe and PayPal]
  S --> C[Cloudinary]
```

When you use Docker, nginx sends the React app to the browser. The browser then calls the Express server directly.

| Part | What it does |
|---|---|
| **React** | Shows the student, instructor and admin pages |
| **Express** | Checks logins and permissions, and handles requests |
| **MongoDB** | Stores the main data, such as users, courses, orders and progress |
| **Redis** | Optional cache and queue. Without it, caching is off and background jobs run directly |
| **Elasticsearch** | Searches the course catalog. If it is unavailable, the app searches MongoDB |
| **Qdrant** | Stores course notes with their embeddings and finds the closest matches |
| **Gemini** | Turns notes and questions into embeddings (numbers that represent their meaning) |
| **Groq** | Runs the AI model for tutor answers, quizzes and smart search |
| **Cloudinary** | Stores course images and videos |

## What happens when a student asks the AI tutor a question

This is what happens on a course page:

```mermaid
sequenceDiagram
  participant S as Student
  participant A as Express
  participant G as Gemini
  participant Q as Qdrant
  participant L as Groq
  S->>A: Question and course ID
  A->>A: Check login and request limit
  A->>G: Turn the question into an embedding
  G-->>A: 768 numbers
  A->>Q: Find the 4 closest chunks from this course
  Q-->>A: Chunks and scores
  alt Best score is below the cutoff
    A-->>S: This isn't covered
  else Good match
    A->>L: Question, course details and chunks
    L-->>A: Answer, a little at a time
    A-->>S: Show the answer as it arrives
  end
```

- If note search fails, the student is told the notes are unavailable.
- On pages without a course, the chat skips note search and gives a general answer.
- Replies use **Server-Sent Events (SSE)**, which let the server send text as it is ready.

## How notes are added

```text
Markdown notes → chunks of up to 150 words → Gemini embeddings → Qdrant
```

`npm run rag:ingest` runs these steps. It creates a course's new embeddings before replacing its old ones. See [AI Tutor: Technical Details](AI-TUTOR.md) for more.

## How payments work

1. The server creates an order and sends the student to Stripe or PayPal.
2. The server confirms the payment with the provider. Signed webhooks can also confirm it.
3. The student is enrolled. Order processing is designed so that a repeated payment message doesn't enrol them twice.
4. The server queues the emails, or sends them directly if Redis is unavailable.

If no payment keys are set, the app uses **demo mode** and doesn't take real payments.

## How login works

- Users can sign in with email and password, or with Google. Two-factor authentication is optional.
- The server gives the browser a short-lived **access token** and stores a **refresh token** in a cookie that JavaScript can't read.
- The server checks Google sign-in tokens with Google. If Google login isn't set up, it refuses them.
- The server checks user roles before allowing access to protected instructor and admin features.

## Where to find the code

| Folder | What's inside |
|---|---|
| `client/src/pages/` | Student, instructor and admin pages |
| `client/src/components/` | Reusable parts of the pages, including the AI chat |
| `server/routes/` | API addresses |
| `server/controllers/` | Code that handles each request |
| `server/models/` | MongoDB data structures |
| `server/middleware/` | Login, role and input checks |
| `server/helpers/` | Shared code for AI, payments, email, search and logging |
| `server/rag-docs/` | Course notes used by the AI tutor |
| `server/eval/` | AI test questions and results |
| `server/tests/` | Server tests |

## Known limits

- The AI tutor checks that a user is logged in, but not that they bought the course. Its answers can include information from that course's notes.
- The tutor refuses some questions that the notes do cover. See the [test results](AI-TUTOR.md#holdout-result-new-questions).
- AI requests are limited to 20 per user per minute. Each server keeps its own count, so running several servers would need a shared limit.
- `/metrics` doesn't need a login. Don't make it public when you deploy the app.
- Elasticsearch and Qdrant have no passwords in this local setup. Protect both before using the app in production.
- Prometheus and Grafana are still being set up.
