// The tutor and quiz are only for students who bought the course, its instructor and admins.
// The tutor is mocked to give a fixed reply, so no LLM is called.
jest.mock("../helpers/tutor", () => ({
  buildTutorMessages: jest.fn(async () => ({
    promptVersion: "none",
    retrieval: { chunks: [] },
    fixedReply: "Not covered in this course.",
    fixedOutcome: "not_covered",
  })),
  getCourseContext: jest.fn(async () => ""),
}));

const { startDb, stopDb, clearDb, api, makeUser, makeCourse } = require("./helpers/setup");
const StudentCourses = require("../models/StudentCourses");
const TutorAnswer = require("../models/TutorAnswer");
const { buildTutorMessages } = require("../helpers/tutor");

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  buildTutorMessages.mockClear();
});

const ask = (user, body) =>
  api().post("/ai/ask-stream").set("Authorization", `Bearer ${user.token}`).send(body);

const buy = (student, course) =>
  StudentCourses.create({ userId: String(student._id), courses: [{ courseId: String(course._id) }] });

describe("AI tutor access", () => {
  it("rejects missing, empty or very long questions", async () => {
    const student = makeUser();
    expect((await ask(student, {})).status).toBe(400);
    expect((await ask(student, { question: "   " })).status).toBe(400);
    expect((await ask(student, { question: "x".repeat(1001) })).status).toBe(400);
    expect((await ask(student, { question: "hi", courseId: 123 })).status).toBe(400);
  });

  it("no longer accepts the question in the URL", async () => {
    const student = makeUser();
    const res = await api().get("/ai/ask-stream?question=hi").set("Authorization", `Bearer ${student.token}`);
    expect(res.status).toBe(404);
  });

  it("blocks students who haven't bought the course, without calling the tutor", async () => {
    const course = await makeCourse(makeUser({ role: "instructor" }));
    const res = await ask(makeUser(), { question: "What is a stream?", courseId: String(course._id) });

    expect(res.status).toBe(403);
    expect(buildTutorMessages).not.toHaveBeenCalled();
  });

  it("blocks invalid or unknown course IDs", async () => {
    const student = makeUser();
    expect((await ask(student, { question: "hi", courseId: "not-an-id" })).status).toBe(403);
    expect((await ask(student, { question: "hi", courseId: "6ab4b90496c7329cc87966a5" })).status).toBe(403);
  });

  it("lets buyers, the instructor and admins ask", async () => {
    const instructor = makeUser({ role: "instructor" });
    const course = await makeCourse(instructor);
    const buyer = makeUser();
    await buy(buyer, course);

    for (const user of [buyer, instructor, makeUser({ role: "admin" })]) {
      const res = await ask(user, { question: "What is a stream?", courseId: String(course._id) });
      expect(res.status).toBe(200);
      expect(res.text).toContain("Not covered in this course.");
    }
    expect(buildTutorMessages).toHaveBeenCalledTimes(3);
  });

  it("lets any logged-in user ask without a course", async () => {
    const res = await ask(makeUser(), { question: "What is Python?" });
    expect(res.status).toBe(200);
  });

  it("blocks quizzes for courses the student hasn't bought", async () => {
    const course = await makeCourse(makeUser({ role: "instructor" }));
    const res = await api()
      .post("/ai/generate-quiz")
      .set("Authorization", `Bearer ${makeUser().token}`)
      .send({ courseId: String(course._id), lectureTitle: "Streams" });
    expect(res.status).toBe(403);
  });
});

describe("deleting my tutor data", () => {
  it("deletes only the logged-in student's records", async () => {
    const me = makeUser();
    const other = makeUser();
    const base = { courseId: null, outcome: "answered", promptVersion: "v", model: "m" };
    await TutorAnswer.create([
      { ...base, answerId: "a1", userId: String(me._id) },
      { ...base, answerId: "a2", userId: String(me._id) },
      { ...base, answerId: "b1", userId: String(other._id) },
    ]);

    const res = await api().delete("/ai/feedback").set("Authorization", `Bearer ${me.token}`);
    expect(res.status).toBe(200);
    expect(res.body.deleted).toBe(2);
    expect(await TutorAnswer.countDocuments({ userId: String(other._id) })).toBe(1);
  });
});

describe("/metrics protection", () => {
  afterEach(() => delete process.env.METRICS_TOKEN);

  it("is open when METRICS_TOKEN isn't set", async () => {
    expect((await api().get("/metrics")).status).toBe(200);
  });

  it("needs the token when METRICS_TOKEN is set", async () => {
    process.env.METRICS_TOKEN = "s3cret-token";
    expect((await api().get("/metrics")).status).toBe(401);
    expect((await api().get("/metrics").set("Authorization", "Bearer wrong")).status).toBe(401);
    expect((await api().get("/metrics").set("Authorization", "Bearer s3cret-token")).status).toBe(200);
  });
});
