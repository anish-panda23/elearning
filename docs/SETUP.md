# Setup Guide

You can run the app in two ways. **Choose one and don't mix them**, because they use different addresses.

| | Option A: Docker | Option B: Development |
|---|---|---|
| **Best for** | Trying the whole app | Changing the code |
| **Open** | http://localhost:8080 | http://localhost:5173 |
| **React and Express run** | In Docker | On your computer |

Both options use http://localhost:5001 for the API, so **only one server can run at a time**.

## What you need

- [Git](https://git-scm.com/)
- [Node.js 22](https://nodejs.org/) or newer
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), open and running
- A MongoDB database, such as one on [MongoDB Atlas](https://www.mongodb.com/atlas)
- A [Groq API key](https://console.groq.com/keys) for AI answers
- A [Gemini API key](https://aistudio.google.com/apikey) for note search

You need the Groq and Gemini keys only for the AI features. Both services have usage limits.

## 1. Download the project

```bash
git clone https://github.com/anish-panda23/elearning.git
cd elearning
```

Each step below starts from this `elearning` folder unless it says otherwise.

## 2. Add your settings

Git ignores these `.env` files. **Never commit them or share your keys.**

### Server: `server/.env`

Copy `server/.env.example` and name the copy `server/.env`. Then set:

| Setting | What to enter |
|---|---|
| `MONGO_URI` | Your MongoDB connection address |
| `JWT_SECRET` | A long random value. Use the command below to create one |
| `LLM_API_KEY` | Your Groq key |
| `EMBED_API_KEY` | Your Gemini key |
| `GOOGLE_CLIENT_ID` | Your Google client ID, only if you want Google login |

To create a value for `JWT_SECRET`, run:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**MongoDB with Docker:** inside Docker, `127.0.0.1` means the container, not your computer. Use MongoDB Atlas, or replace `127.0.0.1` with `host.docker.internal` if MongoDB runs on your computer. Your MongoDB must also allow that connection. If you use Atlas, allow your IP address under **Network Access**.

### Docker: `.env` (Option A only)

Create this file **next to `docker-compose.yml`**:

```bash
VITE_GOOGLE_CLIENT_ID=your_google_client_id
```

### React: `client/.env` (Option B only)

Create this file:

```bash
VITE_API_URL=http://localhost:5001
VITE_GOOGLE_CLIENT_ID=your_google_client_id
```

If you don't use Google login, leave the Google values blank. The Google button may still appear, so use email and password instead.

### Google login (optional)

1. In [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials), create or open a **Web application** OAuth client.
2. Under **Authorized JavaScript origins**, add:
   - `http://localhost`
   - `http://localhost:5173`
   - `http://localhost:8080`
3. Use the **same client ID** in `server/.env` and in the frontend settings for the option you chose.

You don't need a client secret for this login button. Google's changes can take from 5 minutes to a few hours to work.

## 3. Start the app

### Option A: Docker

```bash
docker compose up -d --build redis elasticsearch qdrant server client
docker compose ps
```

When the server says **healthy**, open **http://localhost:8080**.

### Option B: Development

Start the search services and stop the Docker versions of the app:

```bash
docker compose up -d elasticsearch qdrant
docker compose stop server client
```

In one terminal, start the server:

```bash
cd server
npm ci
npm run dev
```

In a second terminal, start React:

```bash
cd client
npm ci
npm run dev
```

Open **http://localhost:5173**.

The Redis service in `docker-compose.yml` can't be reached from outside Docker. In Option B, caching is off and background jobs run directly, unless Redis is also running on your computer.

## 4. Add the AI notes

The app doesn't load the notes automatically. With Qdrant running, open another terminal:

```bash
cd server
npm ci
npm run rag:index
npm run rag:ingest
```

With the notes included in this project, the last command should end with `Done: 14 chunks from 3 courses.`

### If you use a new database

Each folder in `server/rag-docs/` is named after a MongoDB course ID. These IDs won't match your new courses, so the tutor will say that questions about them aren't covered. For each of your courses:

1. Create the course in the app.
2. Open its page as a student and copy the ID at the end of the address: `/course/details/<courseId>`.
3. Create `server/rag-docs/<courseId>/` and add your notes as `.md` files, such as `01-introduction.md`.
4. From the `server` folder, run `npm run rag:ingest` again.

Keep the original folders if you want to run the included AI search test, because its questions use those IDs.

Run ingest again whenever you change the notes. If you remove a course's whole folder, its old notes stay in Qdrant until you delete them there.

## 5. Make yourself an admin (optional)

Sign up in the app first. Then run this from the `server` folder:

```bash
npm run make-admin -- you@example.com
```

Log out and back in to open the admin page.

If your `MONGO_URI` uses `host.docker.internal`, run this from the `elearning` folder instead:

```bash
docker compose exec server node scripts/make-admin.js you@example.com
```

## 6. Run the tests

Run `npm ci` once in each folder before its tests.

| Test | Folder | Command |
|---|---|---|
| Server tests | `server` | `npm test` |
| React tests | `client` | `npm test` |
| AI note search | `server` | `npm run eval:retrieval` |
| AI answers | `server` | `npm run eval:answers` |

- **Server tests** use a temporary database, not yours. The first run may download MongoDB.
- **AI note search** needs Qdrant, a Gemini key and the included notes.
- **AI answers** needs the same things, plus MongoDB and a Groq key. Set `JUDGE_API_KEY` to your Groq key first. This test takes about 10 minutes and counts towards your API limits.

## Other settings (optional)

Set these in `server/.env` only if you need them:

| Feature | Settings |
|---|---|
| Image and video uploads | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| PayPal | `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET_ID`, `PAYPAL_WEBHOOK_ID` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` |
| WhatsApp | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_NUMBER`, `TWILIO_WEBHOOK_URL` |
| WhatsApp AI replies | The WhatsApp settings above, plus `ANTHROPIC_API_KEY` |

Without Stripe or PayPal keys, payments use demo mode. If `SMTP_HOST` is blank, emails aren't sent; the server log shows the recipient and subject instead.

## Fix common problems

| Problem | What to do |
|---|---|
| **Port 5001 is already in use** | Run only one server. Use `docker compose stop server`, or press `Ctrl+C` in the terminal running the other one |
| **The browser shows a CORS error** | Use port **8080** with the Docker server, or **5173** with the development server |
| **Google shows `origin_mismatch`** | Add the exact site address to the matching Google client, then wait. Don't add `/` at the end |
| **Google login doesn't work in Docker** | Check the `.env` file next to `docker-compose.yml`, then run `docker compose up -d --build client` |
| **The server can't connect to MongoDB** | Check `MONGO_URI` and your Atlas network access. For MongoDB on your computer, see step 2 |
| **Elasticsearch gives an empty reply** | It may still be starting. Wait until `docker compose ps` says **healthy** |
| **The tutor says the notes are unavailable** | Check Qdrant, your Gemini key and its limits, then repeat step 4 |
| **The tutor says everything isn't covered** | Check that the notes folder name matches the course ID, then run ingest again |
| **Changes to `server/.env` don't work** | Option A: run `docker compose up -d server`. Option B: restart the server |
| **Server code changes don't appear in Docker** | Run `docker compose up -d --build server` |

To see recent messages from the Docker server, run:

```bash
docker compose logs server --tail 50
```

## Stop the app

If you're using Option B, first press `Ctrl+C` in the server and React terminals. Then, for either option, run:

```bash
docker compose down
```

**Don't add `-v`** unless you want to delete the data saved in Docker, including the search data and AI notes. Either way, data in your separate MongoDB database isn't deleted.
