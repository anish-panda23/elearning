const { startDb, stopDb, clearDb, api, makeUser } = require("./helpers/setup");
const TutorAnswer = require("../models/TutorAnswer");

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

// Creates an answer record, as the tutor does after answering
const makeAnswer = (user, overrides = {}) =>
  TutorAnswer.create({
    answerId: `answer-${Date.now()}-${Math.random()}`,
    userId: String(user._id),
    courseId: "course-1",
    outcome: "answered",
    promptVersion: "course-v2",
    model: "test-model",
    ...overrides,
  });

// Sends feedback as a logged-in user
const vote = (user, body) =>
  api().post("/ai/feedback").set("Authorization", `Bearer ${user.token}`).send(body);

describe("tutor feedback", () => {
  it("requires a login", async () => {
    const res = await api().post("/ai/feedback").send({ answerId: "x", rating: "up" });
    expect(res.status).toBe(401);
  });

  it("rejects invalid input", async () => {
    const student = makeUser();
    const saved = await makeAnswer(student);

    expect((await vote(student, { rating: "up" })).status).toBe(400);
    expect((await vote(student, { answerId: saved.answerId, rating: "great" })).status).toBe(400);
    expect((await vote(student, { answerId: saved.answerId, rating: "up", consent: "yes" })).status).toBe(400);
  });

  it("saves a vote, and lets the student change it", async () => {
    const student = makeUser();
    const saved = await makeAnswer(student);

    const first = await vote(student, { answerId: saved.answerId, rating: "up" });
    expect(first.status).toBe(200);
    expect(first.body.changed).toBe(true);

    const same = await vote(student, { answerId: saved.answerId, rating: "up" });
    expect(same.body.changed).toBe(false);

    const changed = await vote(student, { answerId: saved.answerId, rating: "down" });
    expect(changed.body.changed).toBe(true);

    const record = await TutorAnswer.findOne({ answerId: saved.answerId });
    expect(record.rating).toBe("down");
    expect(record.ratedAt).toBeInstanceOf(Date);
  });

  it("does not let a student vote on someone else's answer", async () => {
    const owner = makeUser();
    const other = makeUser();
    const saved = await makeAnswer(owner);

    const res = await vote(other, { answerId: saved.answerId, rating: "down" });
    expect(res.status).toBe(404);

    const record = await TutorAnswer.findOne({ answerId: saved.answerId });
    expect(record.rating).toBeNull();
  });

  it("does not save the question or answer without consent", async () => {
    const student = makeUser();
    const saved = await makeAnswer(student);

    await vote(student, { answerId: saved.answerId, rating: "down", question: "What is NumPy?", answer: "..." });

    const record = await TutorAnswer.findOne({ answerId: saved.answerId });
    expect(record.consent).toBe(false);
    expect(record.question).toBeNull();
    expect(record.answer).toBeNull();
  });

  it("saves the text with consent, and removes it when consent is withdrawn", async () => {
    const student = makeUser();
    const saved = await makeAnswer(student);

    await vote(student, {
      answerId: saved.answerId,
      rating: "down",
      consent: true,
      question: "What is NumPy?",
      answer: "x".repeat(9000),
    });
    let record = await TutorAnswer.findOne({ answerId: saved.answerId });
    expect(record.question).toBe("What is NumPy?");
    expect(record.answer).toHaveLength(8000);

    await vote(student, { answerId: saved.answerId, rating: "down", consent: false });
    record = await TutorAnswer.findOne({ answerId: saved.answerId });
    expect(record.question).toBeNull();
    expect(record.answer).toBeNull();
  });

  it("counts new and changed votes in the metrics, without personal details", async () => {
    const student = makeUser();
    const saved = await makeAnswer(student, { outcome: "not_covered", promptVersion: "none" });
    const downVotes = async () => {
      const text = (await api().get("/metrics")).text;
      const line = text.split("\n").find((l) =>
        l.startsWith('ai_tutor_feedback_total{rating="down",outcome="not_covered",prompt_version="none"}')
      );
      return line ? Number(line.split(" ").pop()) : 0;
    };

    const start = await downVotes();
    await vote(student, { answerId: saved.answerId, rating: "down" });
    await vote(student, { answerId: saved.answerId, rating: "down", consent: true, question: "q", answer: "a" });
    expect(await downVotes()).toBe(start + 1); // the consent change isn't a new vote

    const metrics = (await api().get("/metrics")).text;
    expect(metrics).not.toContain(saved.answerId);
    expect(metrics).not.toContain(String(student._id));
  });

  it("deletes records automatically after about 90 days", async () => {
    const saved = await makeAnswer(makeUser());
    const days = (saved.expiresAt - saved.createdAt) / (24 * 60 * 60 * 1000);
    expect(Math.round(days)).toBe(90);
  });
});