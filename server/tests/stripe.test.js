// Stripe payments with a fake Stripe client: no network calls, no real keys
jest.mock("../helpers/stripe", () => {
  const fake = {
    checkout: { sessions: { create: jest.fn(), retrieve: jest.fn() } },
    webhooks: { constructEvent: jest.fn() },
  };
  return {
    fake,
    getStripe: () => (process.env.STRIPE_SECRET_KEY ? fake : null),
    isStripeConfigured: () => Boolean(process.env.STRIPE_SECRET_KEY),
    toCents: (amount) => Math.round(Number(amount || 0) * 100),
  };
});

const { fake } = require("../helpers/stripe");
const { startDb, stopDb, clearDb, api, makeUser, makeCourse } = require("./helpers/setup");
const Order = require("../models/Order");
const StudentCourses = require("../models/StudentCourses");

beforeAll(startDb);
afterAll(stopDb);
beforeEach(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_fake";
  jest.clearAllMocks();
  fake.checkout.sessions.create.mockResolvedValue({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" });
});
afterEach(async () => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  await clearDb();
});

const as = (user) => ({ Authorization: `Bearer ${user.token}` });

const startStripeCheckout = async (pricing = 49.99) => {
  const course = await makeCourse(makeUser({ role: "instructor" }), { pricing });
  const student = makeUser();
  const res = await api()
    .post("/student/order/create")
    .set(as(student))
    .send({ courseId: String(course._id), paymentMethod: "stripe" });
  return { course, student, res };
};

const capture = (student, orderId) =>
  api().post("/student/order/capture").set(as(student)).send({ orderId, paymentId: "cs_test_1" });

const paidSession = (orderId) => ({
  id: "cs_test_1",
  payment_status: "paid",
  payment_intent: "pi_123",
  metadata: { orderId: String(orderId) },
});

describe("Stripe checkout", () => {
  it("creates a Checkout Session priced from the database, in cents", async () => {
    const { res } = await startStripeCheckout(49.99);
    expect(res.status).toBe(201);
    expect(res.body.data.approveUrl).toBe("https://checkout.stripe.com/c/pay/cs_test_1");

    const args = fake.checkout.sessions.create.mock.calls[0][0];
    expect(args.line_items[0].price_data.unit_amount).toBe(4999);
    expect(args.metadata.orderId).toBe(String(res.body.data.orderId));
    expect(args.success_url).toContain("session_id={CHECKOUT_SESSION_ID}");

    const order = await Order.findById(res.body.data.orderId);
    expect(order.paymentMethod).toBe("stripe");
    expect(order.paymentId).toBe("cs_test_1");
  });

  it("answers 502 when Stripe is unreachable", async () => {
    fake.checkout.sessions.create.mockRejectedValue(new Error("network down"));
    const { res } = await startStripeCheckout();
    expect(res.status).toBe(502);
  });

  it("refuses PayPal when only Stripe has keys", async () => {
    const course = await makeCourse(makeUser({ role: "instructor" }));
    await api()
      .post("/student/order/create")
      .set(as(makeUser()))
      .send({ courseId: String(course._id), paymentMethod: "paypal" })
      .expect(400);
  });

  it("lists the available payment methods", async () => {
    const { body } = await api().get("/student/order/payment-methods").set(as(makeUser())).expect(200);
    expect(body.data).toEqual({ paypal: false, stripe: true, demo: false });
  });
});

describe("Stripe capture", () => {
  it("enrolls only after Stripe confirms the session is paid", async () => {
    const { student, res } = await startStripeCheckout();
    const orderId = res.body.data.orderId;
    fake.checkout.sessions.retrieve.mockResolvedValue(paidSession(orderId));

    await capture(student, orderId).expect(200);

    expect(fake.checkout.sessions.retrieve).toHaveBeenCalledWith("cs_test_1");
    const order = await Order.findById(orderId);
    expect(order.paymentStatus).toBe("paid");
    expect(order.paymentId).toBe("pi_123");
    const enrolled = await StudentCourses.findOne({ userId: String(student._id) });
    expect(enrolled.courses).toHaveLength(1);
  });

  it("rejects an unpaid session", async () => {
    const { student, res } = await startStripeCheckout();
    fake.checkout.sessions.retrieve.mockResolvedValue({ ...paidSession(res.body.data.orderId), payment_status: "unpaid" });

    await capture(student, res.body.data.orderId).expect(402);
    expect((await Order.findById(res.body.data.orderId)).paymentStatus).toBe("initiated");
  });

  it("rejects a paid session that belongs to a different order", async () => {
    const { student, res } = await startStripeCheckout();
    fake.checkout.sessions.retrieve.mockResolvedValue(paidSession("someone-elses-order"));
    await capture(student, res.body.data.orderId).expect(402);
  });
});

describe("Stripe webhook", () => {
  const sendWebhook = (body = { any: "payload" }) =>
    api()
      .post("/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "t=1,v1=fake")
      .send(JSON.stringify(body));

  it("rejects a bad signature", async () => {
    fake.webhooks.constructEvent.mockImplementation(() => {
      throw new Error("No signatures found");
    });
    await sendWebhook().expect(400);
  });

  it("verifies the signature against the raw body", async () => {
    fake.webhooks.constructEvent.mockReturnValue({ id: "evt_raw", type: "ping", data: { object: {} } });
    await sendWebhook({ hello: "world" }).expect(200);

    const [rawBody, signature, secret] = fake.webhooks.constructEvent.mock.calls[0];
    expect(Buffer.isBuffer(rawBody)).toBe(true);
    expect(rawBody.toString()).toBe('{"hello":"world"}');
    expect(signature).toBe("t=1,v1=fake");
    expect(secret).toBe("whsec_fake");
  });

  it("enrolls the student once, even when Stripe redelivers the event", async () => {
    const { student, res } = await startStripeCheckout();
    const event = {
      id: "evt_1",
      type: "checkout.session.completed",
      data: { object: paidSession(res.body.data.orderId) },
    };
    fake.webhooks.constructEvent.mockReturnValue(event);

    await sendWebhook().expect(200);
    const second = await sendWebhook().expect(200);
    expect(second.body.duplicate).toBe(true);

    expect((await Order.findById(res.body.data.orderId)).paymentStatus).toBe("paid");
    const enrolled = await StudentCourses.findOne({ userId: String(student._id) });
    expect(enrolled.courses).toHaveLength(1);
  });

  it("answers 503 when the webhook secret is missing", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    await sendWebhook().expect(503);
  });
});
