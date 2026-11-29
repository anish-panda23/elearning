// Email notifications: which events send which emails, and that templates are safe
jest.mock("../helpers/mailer", () => ({ sendMail: jest.fn().mockResolvedValue({}) }));

const { sendMail } = require("../helpers/mailer");
const { renderEmail, escapeHtml } = require("../helpers/email-templates");
const { startDb, stopDb, clearDb, api, makeUser, makeCourse } = require("./helpers/setup");
const User = require("../models/User");

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);
beforeEach(() => sendMail.mockClear());

// Without Redis, emails are sent in the background right after the response; wait for them
const waitForEmails = async (count) => {
  for (let i = 0; i < 50 && sendMail.mock.calls.length < count; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return sendMail.mock.calls.map(([mail]) => mail);
};

describe("email templates", () => {
  it("escapes user-provided text", () => {
    expect(escapeHtml(`<script>"x" & 'y'</script>`)).toBe("&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;");

    const { html } = renderEmail("receipt", { orderId: "1", courseTitle: "<img src=x onerror=alert(1)>", amount: 5 });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
  });

  it("formats the amount and links back to the app", () => {
    process.env.CLIENT_URL = "https://learn.example.com";
    const { subject, html } = renderEmail("receipt", { orderId: "A1", courseTitle: "Node", amount: "49.5" });
    expect(subject).toBe("Your receipt for Node");
    expect(html).toContain("$49.50");
    expect(html).toContain("https://learn.example.com/student-courses");
    delete process.env.CLIENT_URL;
  });

  it("tailors the welcome email to the role", () => {
    expect(renderEmail("welcome", { userName: "A", role: "instructor" }).html).toContain("/instructor");
    expect(renderEmail("welcome", { userName: "A", role: "user" }).html).toContain("/courses");
  });

  it("throws on an unknown template", () => {
    expect(() => renderEmail("nope", {})).toThrow("Unknown email template");
  });
});

describe("notification triggers", () => {
  it("sends a welcome email on sign up", async () => {
    await api()
      .post("/auth/register")
      .send({ userName: "newbie", userEmail: "newbie@test.com", password: "secret123", role: "instructor" })
      .expect(201);

    const [mail] = await waitForEmails(1);
    expect(mail.to).toBe("newbie@test.com");
    expect(mail.subject).toBe("Welcome to E-Learning");
    expect(mail.html).toContain("Welcome, newbie!");
  });

  it("emails the student a receipt and the instructor a sale notice after payment", async () => {
    const instructor = makeUser({ role: "instructor", userEmail: "teacher@test.com", userName: "Teacher" });
    await User.create({ _id: instructor._id, userName: "Teacher", userEmail: "teacher@test.com", role: "instructor" });
    const course = await makeCourse(instructor, { title: "Docker Basics", pricing: 20 });
    const student = makeUser({ userEmail: "student@test.com", userName: "Stu" });
    const auth = { Authorization: `Bearer ${student.token}` };

    // No payment keys in tests, so the demo checkout flow is used
    const { body } = await api().post("/student/order/create").set(auth).send({ courseId: String(course._id) });
    await api().post("/student/order/capture").set(auth).send({ orderId: body.data.orderId }).expect(200);

    const mails = await waitForEmails(2);
    const receipt = mails.find((m) => m.to === "student@test.com");
    const sale = mails.find((m) => m.to === "teacher@test.com");
    expect(receipt.subject).toBe("Your receipt for Docker Basics");
    expect(receipt.html).toContain("$20.00");
    expect(sale.subject).toBe("New enrollment in Docker Basics");
    expect(sale.html).toContain("Stu");
  });

  it("sends nothing extra when a capture is retried", async () => {
    const course = await makeCourse(makeUser({ role: "instructor" }));
    const student = makeUser();
    const auth = { Authorization: `Bearer ${student.token}` };
    const { body } = await api().post("/student/order/create").set(auth).send({ courseId: String(course._id) });

    await api().post("/student/order/capture").set(auth).send({ orderId: body.data.orderId });
    await waitForEmails(1);
    await api().post("/student/order/capture").set(auth).send({ orderId: body.data.orderId });
    await new Promise((resolve) => setTimeout(resolve, 100));

    // One receipt only; the instructor here has no account in the database, so no sale email
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
