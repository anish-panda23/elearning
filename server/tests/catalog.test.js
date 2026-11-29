const { startDb, stopDb, clearDb, api, makeUser, makeCourse } = require("./helpers/setup");
const Review = require("../models/Review");

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);

// Elasticsearch isn't running in tests, so this exercises the MongoDB path
const catalog = (query = "") => api().get(`/student/course/get${query ? `?${query}` : ""}`).expect(200);
const titles = (res) => res.body.data.map((c) => c.title);

const seed = async () => {
  const instructor = makeUser({ role: "instructor" });
  const add = (title, overrides) =>
    makeCourse(instructor, { title, category: "web-development", level: "beginner", primaryLanguage: "english", ...overrides });

  const react = await add("React Basics", { pricing: 0, students: [{ studentId: "a" }, { studentId: "b" }, { studentId: "c" }] });
  const node = await add("Node in Depth", { pricing: 49, level: "advanced", category: "backend-development", students: [{ studentId: "a" }] });
  const ml = await add("Intro to ML", { pricing: 15, category: "machine-learning", primaryLanguage: "spanish" });
  const docker = await add("Docker for Teams", { pricing: 99, level: "intermediate", category: "cloud-computing" });

  await Review.create([
    { courseId: String(ml._id), userId: "u1", userName: "A", rating: 5 },
    { courseId: String(ml._id), userId: "u2", userName: "B", rating: 4 },
    { courseId: String(node._id), userId: "u1", userName: "A", rating: 3 },
  ]);
  return { react, node, ml, docker };
};

describe("course catalog", () => {
  it("lists every course, most popular first by default", async () => {
    await seed();
    const res = await catalog();
    expect(res.body.total).toBe(4);
    expect(titles(res).slice(0, 2)).toEqual(["React Basics", "Node in Depth"]);
  });

  it("adds counts and ratings but never exposes students' names or emails", async () => {
    await seed();
    const { body } = await catalog();
    const node = body.data.find((c) => c.title === "Node in Depth");
    expect(node).toMatchObject({ studentCount: 1, averageRating: 3, reviewCount: 1 });
    expect(node).not.toHaveProperty("students");
  });

  it("combines filters: OR within a section, AND across sections", async () => {
    await seed();
    const res = await catalog("level=beginner,advanced&primaryLanguage=english");
    expect(titles(res).sort()).toEqual(["Node in Depth", "React Basics"]);
  });

  it.each([
    ["free", ["React Basics"]],
    ["under-20", ["Intro to ML"]],
    ["20-50", ["Node in Depth"]],
    ["over-50", ["Docker for Teams"]],
    ["free,over-50", ["Docker for Teams", "React Basics"]],
  ])("filters by price bucket %s", async (price, expected) => {
    await seed();
    const res = await catalog(`price=${price}`);
    expect(titles(res).sort()).toEqual(expected);
  });

  it("counts each section's options with the other sections' filters applied", async () => {
    await seed();
    const { body } = await catalog("level=beginner");

    // Level counts ignore the level filter itself, so the other levels stay visible
    expect(body.facets.level).toEqual({ beginner: 2, advanced: 1, intermediate: 1 });
    // Other sections only count beginner courses
    expect(body.facets.category).toEqual({ "web-development": 1, "machine-learning": 1 });
    expect(body.facets.price).toEqual({ free: 1, "under-20": 1 });
  });

  it.each([
    ["price-lowtohigh", ["React Basics", "Intro to ML", "Node in Depth", "Docker for Teams"]],
    ["price-hightolow", ["Docker for Teams", "Node in Depth", "Intro to ML", "React Basics"]],
    ["title-atoz", ["Docker for Teams", "Intro to ML", "Node in Depth", "React Basics"]],
    ["rating", ["Intro to ML", "Node in Depth"]],
    ["newest", ["Docker for Teams", "Intro to ML", "Node in Depth", "React Basics"]],
  ])("sorts by %s", async (sortBy, expectedStart) => {
    await seed();
    const res = await catalog(`sortBy=${sortBy}`);
    expect(titles(res).slice(0, expectedStart.length)).toEqual(expectedStart);
  });

  it("searches titles case-insensitively and treats regex characters as text", async () => {
    await seed();
    expect(titles(await catalog("q=docker"))).toEqual(["Docker for Teams"]);
    expect((await catalog(`q=${encodeURIComponent(".*")}`)).body.total).toBe(0);
  });

  it("returns empty facets and results for an empty catalog", async () => {
    const { body } = await catalog("level=beginner");
    expect(body).toMatchObject({ total: 0, data: [], facets: { level: {}, category: {}, primaryLanguage: {}, price: {} } });
  });
});
