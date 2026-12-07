# Runbook: AI tutor alerts

What to do when a Prometheus alert fires. Dashboards: Grafana → **AI Tutor** (overview) and **AI Tutor details** (click an outcome to drill down).

## ServerDown (critical)
Prometheus can't scrape `server:5001/metrics`.
1. `docker compose ps` — is `server` running? If it's restarting: `docker compose logs --tail 100 server`.
2. Common causes: MongoDB unreachable (`MONGO_URI`), a missing env value, a crash on startup.
3. If `METRICS_TOKEN` is set, check Prometheus sends the same token (a 401 also shows as down).

## TutorHighFailureRate (warning)
More than 10% of tutor requests end in `error` or `notes_unavailable`.
1. Details dashboard → filter `outcome=error` or `notes_unavailable`.
2. `notes_unavailable`: Qdrant or the embedding API is down. Check `docker compose logs qdrant` and the embedding key/quota.
3. `error`: usually the LLM provider (rate limit, outage, timeout). Check server logs for `ai_tutor_request` with `outcome: "error"` and the provider's status page.

## TutorSlow (warning)
95th percentile answer time is over 10 s.
1. Compare "first token" vs "total duration" charts: slow first token = slow search or provider queue; slow total = long answers.
2. Check the provider's status page. Timeouts are `LLM_TIMEOUT_MS` / `EMBED_TIMEOUT_MS`.

## TutorTokenSpike (warning)
Over 200k tokens used in one hour — cost risk.
1. Tokens chart by model: is it one model / prompt version?
2. Check logs for many `ai_tutor_request` events in a short time. The per-user limit is 20 requests/min; a spike across many accounts may mean abuse or a client loop.
3. If needed, lower the rate limit in `server/routes/ai-routes/index.js` or rotate the LLM key.

## Student data requests
- A student can delete all their tutor records with `DELETE /ai/feedback` (logged in).
- Records are deleted automatically after 90 days (TTL index on `expiresAt`).
