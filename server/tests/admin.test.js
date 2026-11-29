const { startDb, stopDb, clearDb, api, makeUser, makeCourse } = require("./helpers/setup");
const User = require("../models/User");
const Order = require("../models/Order");

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);

const as = (user) => ({ Authorization: `Bearer ${user.token}` });

// makeUser only signs a token; admin endpoints also read users from the database
const saveUser = async (overrides) => {
  const user = makeUser(overrides);
  await User.create({ _id: user._id, userName: user.userName, userEmail: user.userEmail, role: user.role });
  return user;
};

const paidOrder = (course, overrides = {}) =>
  Order.create({
    userId: "student-1",
    userName: "Student One",
    userEmail: "s1@test.com",
    courseId: String(course._id),
    courseTitle: course.title,
    instructorId: course.instructorId,
    instructorName: course.instructorName,
    coursePricing: String(course.pricing),
    paymentMethod: "paypal",
    paymentStatus: "paid",
    orderDate: new Date(),
    ...overrides,
  });

describe("admin access control", () => {
  it("requires a token", async () => {
    await api().get("/admin/overview").expect(401);
  });

  it.each(["user", "instructor"])("blocks the %s role", async (role) => {
    await api().get("/admin/overview").set(as(makeUser({ role }))).expect(403);
    await api().get("/admin/users").set(as(makeUser({ role }))).expect(403);
  });

  it("does not let anyone register as admin", async () => {
    await api()
      .post("/auth/register")
      .send({ userName: "sneaky", userEmail: "sneaky@test.com", password: "secret123", role: "admin" })
      .expect(201);
    const user = await User.findOne({ userEmail: "sneaky@test.com" });
    expect(user.role).toBe("user");
  });
});

describe("GET /admin/overview", () => {
  it("returns zeroed stats on an empty platform", async () => {
    const admin = await saveUser({ role: "admin" });
    const { body } = await api().get("/admin/overview").set(as(admin)).expect(200);

    expect(body.data.revenue.total).toBe(0);
    expect(body.data.orders).toEqual({ total: 0, paid: 0, pending: 0, conversionRate: 0 });
    expect(body.data.monthly).toHaveLength(6);
    expect(body.data.signups).toHaveLength(6);
  });

  it("aggregates users, revenue, payment methods and top courses", async () => {
    const admin = await saveUser({ role: "admin" });
    const instructor = await saveUser({ role: "instructor" });
    await saveUser();
    await saveUser();
    const course = await makeCourse(instructor, { pricing: 50, students: [{ studentId: "a" }, { studentId: "b" }] });
    const cheap = await makeCourse(instructor, { title: "Cheap", pricing: 10 });

    await paidOrder(course);
    await paidOrder(course, { paymentMethod: "stripe" });
    await paidOrder(cheap);
    await paidOrder(cheap, { paymentStatus: "initiated" }); // abandoned checkout: not revenue

    const { body } = await api().get("/admin/overview").set(as(admin)).expect(200);
    const { data } = body;

    expect(data.users).toEqual({ total: 4, students: 2, instructors: 1, admins: 1 });
    expect(data.courses.total).toBe(2);
    expect(data.enrollments).toBe(2);
    expect(data.revenue.total).toBe(110);
    expect(data.revenue.averageOrderValue).toBeCloseTo(36.67);
    expect(data.orders).toEqual({ total: 4, paid: 3, pending: 1, conversionRate: 75 });
    expect(data.revenue.byPaymentMethod).toEqual(
      expect.arrayContaining([
        { method: "paypal", revenue: 60, sales: 2 },
        { method: "stripe", revenue: 50, sales: 1 },
      ])
    );
    expect(data.topCourses[0]).toMatchObject({ title: course.title, revenue: 100, sales: 2 });
    expect(data.topInstructors[0]).toMatchObject({ revenue: 110, sales: 3, courses: 2 });
    expect(data.monthly.at(-1)).toMatchObject({ revenue: 110, sales: 3 });
    expect(data.signups.at(-1).signups).toBe(4);
    expect(data.recentOrders).toHaveLength(4);
  });
});

describe("GET /admin/users", () => {
  it("searches, filters by role and never leaks secrets", async () => {
    const admin = await saveUser({ role: "admin" });
    await User.create({ userName: "alice", userEmail: "alice@test.com", role: "user", password: "hash", twoFactorSecret: "s" });
    await User.create({ userName: "bob", userEmail: "bob@test.com", role: "instructor", password: "hash" });

    const search = await api().get("/admin/users?search=ALI").set(as(admin)).expect(200);
    expect(search.body.data.users.map((u) => u.userName)).toEqual(["alice"]);
    expect(search.body.data.users[0]).not.toHaveProperty("password");
    expect(search.body.data.users[0]).not.toHaveProperty("twoFactorSecret");
    expect(search.body.data.users[0].joinedAt).toBeDefined();

    const instructors = await api().get("/admin/users?role=instructor").set(as(admin)).expect(200);
    expect(instructors.body.data.users.map((u) => u.userName)).toEqual(["bob"]);
  });

  it("treats regex characters in the search as plain text", async () => {
    const admin = await saveUser({ role: "admin" });
    await User.create({ userName: "carol", userEmail: "carol@test.com" });
    const { body } = await api().get("/admin/users?search=.*").set(as(admin)).expect(200);
    expect(body.data.total).toBe(0);
  });

  it("paginates", async () => {
    const admin = await saveUser({ role: "admin" });
    await User.insertMany(Array.from({ length: 5 }, (_, i) => ({ userName: `u${i}`, userEmail: `u${i}@t.com` })));
    const { body } = await api().get("/admin/users?limit=2&page=2").set(as(admin)).expect(200);
    expect(body.data).toMatchObject({ page: 2, limit: 2, total: 6, totalPages: 3 });
    expect(body.data.users).toHaveLength(2);
  });
});

describe("PUT /admin/users/:id/role", () => {
  it("changes another user's role", async () => {
    const admin = await saveUser({ role: "admin" });
    const target = await saveUser();
    const { body } = await api()
      .put(`/admin/users/${target._id}/role`)
      .set(as(admin))
      .send({ role: "instructor" })
      .expect(200);
    expect(body.data.role).toBe("instructor");
    expect((await User.findById(target._id)).role).toBe("instructor");
  });

  it("rejects unknown roles, unknown users and changing your own role", async () => {
    const admin = await saveUser({ role: "admin" });
    const target = await saveUser();
    await api().put(`/admin/users/${target._id}/role`).set(as(admin)).send({ role: "superuser" }).expect(400);
    await api().put(`/admin/users/${makeUser()._id}/role`).set(as(admin)).send({ role: "user" }).expect(404);
    await api().put("/admin/users/not-an-id/role").set(as(admin)).send({ role: "user" }).expect(404);
    await api().put(`/admin/users/${admin._id}/role`).set(as(admin)).send({ role: "user" }).expect(400);
  });
});
