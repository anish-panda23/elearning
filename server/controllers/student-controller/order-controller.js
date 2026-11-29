const { sendReceiptEmail, sendInstructorSaleEmail } = require("../../helpers/queue");
const { invalidateCache } = require("../../helpers/redis");
const { emitToUsers } = require("../../helpers/socket");
const mongoose = require("mongoose");
const paypal = require("../../helpers/paypal");
const { getStripe, isStripeConfigured, toCents } = require("../../helpers/stripe");
const Order = require("../../models/Order");
const Course = require("../../models/Course");
const User = require("../../models/User");
const StudentCourses = require("../../models/StudentCourses");

const PAYMENT_METHODS = ["paypal", "stripe"];

const isPaypalConfigured = () => Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET_ID);

// Demo mode: no payment provider has keys, so the built-in mock checkout page is used
const isDemoMode = () => !isPaypalConfigured() && !isStripeConfigured();

const clientUrl = () => process.env.CLIENT_URL || "http://localhost:5173";

const mockCheckoutUrl = (order) =>
  `${clientUrl()}/checkout?orderId=${order._id}&courseTitle=${encodeURIComponent(order.courseTitle)}&coursePricing=${order.coursePricing}&courseImage=${encodeURIComponent(order.courseImage || "")}`;

const createPaypalPayment = (order) =>
  new Promise((resolve, reject) =>
    paypal.payment.create(
      {
        intent: "sale",
        payer: { payment_method: "paypal" },
        redirect_urls: {
          return_url: `${clientUrl()}/payment-return`,
          cancel_url: `${clientUrl()}/payment-cancel`,
        },
        transactions: [
          {
            item_list: {
              items: [
                {
                  name: order.courseTitle,
                  sku: order.courseId,
                  price: Number(order.coursePricing).toFixed(2),
                  currency: "USD",
                  quantity: 1,
                },
              ],
            },
            amount: { currency: "USD", total: Number(order.coursePricing).toFixed(2) },
            description: order.courseTitle,
          },
        ],
      },
      (error, paymentInfo) => (error ? reject(error) : resolve(paymentInfo))
    )
  );

// Stripe Checkout: Stripe hosts the card form, so card numbers never touch this server
const createStripeSession = (order) =>
  getStripe().checkout.sessions.create({
    mode: "payment",
    customer_email: order.userEmail || undefined,
    client_reference_id: String(order._id),
    metadata: { orderId: String(order._id), courseId: order.courseId, userId: order.userId },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: toCents(order.coursePricing),
          product_data: { name: order.courseTitle },
        },
      },
    ],
    // {CHECKOUT_SESSION_ID} is filled in by Stripe on redirect
    success_url: `${clientUrl()}/payment-return?provider=stripe&orderId=${order._id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl()}/course/details/${order.courseId}`,
  });

const createOrder = async (req, res) => {
  try {
    const { userId, orderDate, courseId } = req.body;
    const paymentMethod = PAYMENT_METHODS.includes(req.body.paymentMethod) ? req.body.paymentMethod : "paypal";

    // Price, title and instructor come from the database, never from the client
    const course = mongoose.isValidObjectId(courseId) ? await Course.findById(courseId).lean() : null;
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    if ((course.students || []).some((s) => s.studentId === userId)) {
      return res.status(409).json({ success: false, message: "You already own this course" });
    }
    if (!isDemoMode()) {
      const available = paymentMethod === "stripe" ? isStripeConfigured() : isPaypalConfigured();
      if (!available) {
        return res.status(400).json({ success: false, message: `${paymentMethod} payments are not available` });
      }
    }

    const order = await Order.create({
      userId,
      userName: req.user.userName,
      userEmail: req.user.userEmail,
      orderStatus: "pending",
      paymentMethod,
      paymentStatus: "initiated",
      orderDate: orderDate || new Date(),
      instructorId: course.instructorId,
      instructorName: course.instructorName,
      courseImage: course.image,
      courseTitle: course.title,
      courseId,
      coursePricing: Number(course.pricing) || 0,
    });

    const respond = (approveUrl) =>
      res.status(201).json({ success: true, data: { approveUrl, orderId: order._id, paymentMethod } });

    if (isDemoMode()) return respond(mockCheckoutUrl(order));

    if (paymentMethod === "stripe") {
      try {
        const session = await createStripeSession(order);
        // Lets the capture step and the Stripe webhook find this order by session id
        order.paymentId = session.id;
        await order.save();
        return respond(session.url);
      } catch (e) {
        console.log("Stripe checkout error:", e.message);
        return res.status(502).json({ success: false, message: "Could not start card payment" });
      }
    }

    try {
      const paymentInfo = await createPaypalPayment(order);
      // Lets the PayPal webhook find this order by payment id
      order.paymentId = paymentInfo.id;
      await order.save();
      return respond(paymentInfo.links.find((link) => link.rel === "approval_url").href);
    } catch (e) {
      console.log("PayPal API error, using direct checkout fallback:", e.response || e.message);
      return respond(mockCheckoutUrl(order));
    }
  } catch (err) {
    console.log(err);
    res.status(500).json({
      success: false,
      message: "Some error occured!",
    });
  }
};

const executePaypalPayment = (paymentId, payerId) =>
  new Promise((resolve, reject) =>
    paypal.payment.execute(paymentId, { payer_id: payerId }, (error, payment) =>
      error ? reject(error) : resolve(payment)
    )
  );

// The payment intent id is what shows up in the Stripe dashboard and on refunds
const stripePaymentIntentId = (session) =>
  typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;

// Idempotent: the pending -> paid transition is a single atomic update, so a double click,
// a client retry and a provider webhook can all call this and the student is enrolled once.
const finalizeOrder = async (orderId, { paymentId, payerId } = {}) => {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, paymentStatus: { $ne: "paid" } },
    {
      $set: {
        paymentStatus: "paid",
        orderStatus: "confirmed",
        ...(paymentId && { paymentId }),
        ...(payerId && { payerId }),
      },
    },
    { new: true }
  );

  if (!order) {
    return { order: await Order.findById(orderId), alreadyProcessed: true };
  }

  const enrolledCourse = {
    courseId: order.courseId,
    title: order.courseTitle,
    instructorId: order.instructorId,
    instructorName: order.instructorName,
    dateOfPurchase: order.orderDate,
    courseImage: order.courseImage,
  };

  // Two-step upsert: create the user's document if needed, then push only if not already enrolled
  await StudentCourses.updateOne(
    { userId: order.userId },
    { $setOnInsert: { userId: order.userId, courses: [] } },
    { upsert: true }
  );
  await StudentCourses.updateOne(
    { userId: order.userId, "courses.courseId": { $ne: order.courseId } },
    { $push: { courses: enrolledCourse } }
  );

  await Course.updateOne(
    { _id: order.courseId, "students.studentId": { $ne: order.userId } },
    {
      $push: {
        students: {
          studentId: order.userId,
          studentName: order.userName,
          studentEmail: order.userEmail,
          paidAmount: order.coursePricing,
        },
      },
    }
  );

  // Side effects run in the background (BullMQ when Redis is up) so checkout is not blocked
  sendReceiptEmail({
    email: order.userEmail,
    orderId: String(order._id),
    courseTitle: order.courseTitle,
    amount: order.coursePricing,
    paymentMethod: order.paymentMethod === "stripe" ? "Card (Stripe)" : "PayPal",
  });
  const instructor = mongoose.isValidObjectId(order.instructorId)
    ? await User.findById(order.instructorId).select("userEmail userName").lean()
    : null;
  if (instructor) {
    sendInstructorSaleEmail({
      email: instructor.userEmail,
      instructorName: instructor.userName,
      studentName: order.userName,
      courseTitle: order.courseTitle,
      amount: order.coursePricing,
    });
  }
  invalidateCache("courses:list:*");
  emitToUsers([order.instructorId], "notification", {
    type: "new-enrollment",
    message: `${order.userName} enrolled in ${order.courseTitle}`,
    courseId: order.courseId,
  });

  return { order, alreadyProcessed: false };
};

// Asks the provider whether the money really arrived; the client's word is never enough.
// Returns { verified: ids-to-record } or { error: { status, message } }.
const verifyPayment = async (order, { paymentId, payerId }) => {
  if (order.paymentStatus === "paid" || isDemoMode()) return { verified: {} };

  if (order.paymentMethod === "stripe") {
    if (!isStripeConfigured()) return { error: { status: 402, message: "Card payments are not available" } };
    try {
      const session = await getStripe().checkout.sessions.retrieve(order.paymentId);
      if (session.payment_status !== "paid" || session.metadata?.orderId !== String(order._id)) {
        return { error: { status: 402, message: "Payment was not completed" } };
      }
      return { verified: { paymentId: stripePaymentIntentId(session) } };
    } catch (e) {
      console.log("Stripe session lookup error:", e.message);
      return { error: { status: 402, message: "Payment could not be verified" } };
    }
  }

  if (!isPaypalConfigured()) return { error: { status: 402, message: "PayPal payments are not available" } };
  try {
    const payment = await executePaypalPayment(paymentId, payerId);
    if (payment.state !== "approved") return { error: { status: 402, message: "Payment was not approved" } };
    return { verified: { paymentId, payerId } };
  } catch (e) {
    console.log("PayPal execute error:", e.response || e.message);
    return { error: { status: 402, message: "Payment could not be completed" } };
  }
};

const capturePaymentAndFinalizeOrder = async (req, res) => {
  try {
    const { paymentId, payerId, orderId } = req.body;

    const order = mongoose.isValidObjectId(orderId) ? await Order.findById(orderId) : null;

    if (!order || order.userId !== String(req.user._id)) {
      return res.status(404).json({
        success: false,
        message: "Order can not be found",
      });
    }

    const { verified, error } = await verifyPayment(order, { paymentId, payerId });
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // In demo mode the mock checkout ids are recorded as-is
    const ids = isDemoMode() ? { paymentId, payerId } : verified;
    const result = await finalizeOrder(orderId, ids);

    res.status(200).json({
      success: true,
      message: result.alreadyProcessed ? "Order already confirmed" : "Order confirmed",
      data: result.order,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({
      success: false,
      message: "Some error occured!",
    });
  }
};

// Tells the checkout UI which payment buttons to show
const getPaymentMethods = (req, res) => {
  const demo = isDemoMode();
  res.status(200).json({
    success: true,
    data: { paypal: demo || isPaypalConfigured(), stripe: demo || isStripeConfigured(), demo },
  });
};

module.exports = { createOrder, capturePaymentAndFinalizeOrder, finalizeOrder, getPaymentMethods };
