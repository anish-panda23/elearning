const client = require("prom-client");
const { logger, registry } = require("./observability");

const requests = new client.Counter({
  name: "ai_tutor_requests_total",
  help: "Tutor requests by outcome, model and prompt version",
  labelNames: ["outcome", "model", "prompt_version"],
  registers: [registry],
});

const duration = new client.Histogram({
  name: "ai_tutor_duration_seconds",
  help: "Total tutor response time, including search",
  labelNames: ["outcome"],
  buckets: [0.25, 0.5, 1, 2, 3, 5, 10, 30, 60],
  registers: [registry],
});

const firstToken = new client.Histogram({
  name: "ai_tutor_first_token_seconds",
  help: "Time until the first text from the model, including search",
  buckets: [0.25, 0.5, 1, 2, 3, 5, 10, 30],
  registers: [registry],
});

const tokens = new client.Counter({
  name: "ai_tutor_tokens_total",
  help: "Tokens reported by the chat model",
  labelNames: ["type", "model"],
  registers: [registry],
});

const topScore = new client.Histogram({
  name: "ai_tutor_top_score",
  help: "Best course-note search score",
  buckets: [0.7, 0.72, 0.74, 0.76, 0.78, 0.8, 0.82, 0.84, 0.86, 0.9, 1],
  registers: [registry],
});

// Counts each new or changed vote. A changed vote adds 1 to the new rating and
// doesn't remove the old one, so this shows voting activity, not current totals.
const feedback = new client.Counter({
  name: "ai_tutor_feedback_total",
  help: "Student 👍/👎 votes on tutor answers, counted when a vote is new or changed",
  labelNames: ["rating", "outcome", "prompt_version"],
  registers: [registry],
});

// Start each expected combination at 0. Otherwise the first vote creates the counter at 1,
// and increase() in Prometheus can't see it, because there's no earlier value to compare with.
const FEEDBACK_SERIES = [
  ["not_covered", "none"],
  ["answered", "course-v2"],
  ["model_refused", "course-v2"],
  ["answered", "general-v1"],
];
for (const rating of ["up", "down"]) {
  for (const [outcome, promptVersion] of FEEDBACK_SERIES) {
    feedback.inc({ rating, outcome, prompt_version: promptVersion }, 0);
  }
}

function recordTutorFeedback({ rating, outcome, promptVersion }) {
  feedback.inc({ rating, outcome, prompt_version: promptVersion });
}

// Never pass the question, answer, name, email or user ID to this function
function recordTutorRequest({ outcome, model, promptVersion, durationMs, firstTokenMs, usage, score }) {
  requests.inc({ outcome, model, prompt_version: promptVersion });
  duration.observe({ outcome }, durationMs / 1000);
  if (firstTokenMs != null) firstToken.observe(firstTokenMs / 1000);
  if (score != null) topScore.observe(score);
  if (usage) {
    tokens.inc({ type: "prompt", model }, usage.prompt_tokens || 0);
    tokens.inc({ type: "completion", model }, usage.completion_tokens || 0);
  }

  logger.info({
    event: "ai_tutor_request",
    outcome,
    model,
    promptVersion,
    durationMs: Math.round(durationMs),
    firstTokenMs: firstTokenMs == null ? null : Math.round(firstTokenMs),
    promptTokens: usage?.prompt_tokens ?? null,
    completionTokens: usage?.completion_tokens ?? null,
    topScore: score ?? null,
  });
}

module.exports = { recordTutorRequest, recordTutorFeedback };