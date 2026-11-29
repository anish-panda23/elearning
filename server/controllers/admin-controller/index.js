const mongoose = require("mongoose");
const User = require("../../models/User");
const Course = require("../../models/Course");
const Order = require("../../models/Order");
const CourseProgress = require("../../models/CourseProgress");

const MONTHS_BACK = 6;
const ROLES = ["user", "instructor", "admin"];
const revenue = { $sum: { $toDouble: "$coursePricing" } };

const monthsWindow = () => {
  const since = new Date();
  since.setMonth(since.getMonth() - (MONTHS_BACK - 1), 1);
  since.setHours(0, 0, 0, 0);
  return since;
};

// Turns [{ _id: { year, month }, ...values }] into exactly MONTHS_BACK points, zero-filled
const fillMonths = (since, rows, pick) =>
  Array.from({ length: MONTHS_BACK }, (_, i) => {
    const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
    const hit = rows.find((r) => r._id.year === d.getFullYear() && r._id.month === d.getMonth() + 1);
    return { label: d.toLocaleString("en-US", { month: "short" }), year: d.getFullYear(), ...pick(hit) };
  });

const round = (n, digits = 2) => Math.round(Number(n || 0) * 10 ** digits) / 10 ** digits;

// GET /admin/overview — platform-wide numbers, all computed by MongoDB aggregations
const getOverview = async (req, res) => {
  try {
    const since = monthsWindow();
    // User has no createdAt field, but every ObjectId embeds its creation time
    const sinceId = mongoose.Types.ObjectId.createFromTime(Math.floor(since.getTime() / 1000));
    const paid = { paymentStatus: "paid" };
    const byMonth = (dateExpr) => ({ year: { $year: dateExpr }, month: { $month: dateExpr } });

    const [
      usersByRole,
      signupsByMonth,
      courseStats,
      revenueByMonth,
      revenueByMethod,
      topCourses,
      topInstructors,
      orderStatusCounts,
      completions,
      recentOrders,
    ] = await Promise.all([
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      User.aggregate([
        { $match: { _id: { $gte: sinceId } } },
        { $group: { _id: byMonth({ $toDate: "$_id" }), signups: { $sum: 1 } } },
      ]),
      Course.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            published: { $sum: { $cond: [{ $eq: ["$isPublised", true] }, 1, 0] } },
            enrollments: { $sum: { $size: { $ifNull: ["$students", []] } } },
          },
        },
      ]),
      Order.aggregate([
        { $match: { ...paid, orderDate: { $gte: since } } },
        { $group: { _id: byMonth("$orderDate"), revenue, sales: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: paid },
        { $group: { _id: { $ifNull: ["$paymentMethod", "paypal"] }, revenue, sales: { $sum: 1 } } },
        { $sort: { revenue: -1 } },
      ]),
      Order.aggregate([
        { $match: paid },
        {
          $group: {
            _id: "$courseId",
            title: { $first: "$courseTitle" },
            instructorName: { $first: "$instructorName" },
            revenue,
            sales: { $sum: 1 },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
      ]),
      Order.aggregate([
        { $match: paid },
        {
          $group: {
            _id: "$instructorId",
            instructorName: { $first: "$instructorName" },
            revenue,
            sales: { $sum: 1 },
            courses: { $addToSet: "$courseId" },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
      ]),
      Order.aggregate([{ $group: { _id: "$paymentStatus", count: { $sum: 1 } } }]),
      CourseProgress.countDocuments({ completed: true }),
      Order.find()
        .sort({ orderDate: -1 })
        .limit(10)
        .select("userName userEmail courseTitle coursePricing paymentMethod paymentStatus orderDate")
        .lean(),
    ]);

    const roleCount = (role) => usersByRole.find((r) => r._id === role)?.count || 0;
    const statusCount = (status) => orderStatusCounts.find((s) => s._id === status)?.count || 0;
    const totalOrders = orderStatusCounts.reduce((sum, s) => sum + s.count, 0);
    const paidOrders = statusCount("paid");
    const totalRevenue = revenueByMethod.reduce((sum, m) => sum + m.revenue, 0);
    const courses = courseStats[0] || { total: 0, published: 0, enrollments: 0 };

    res.status(200).json({
      success: true,
      data: {
        users: {
          total: usersByRole.reduce((sum, r) => sum + r.count, 0),
          students: roleCount("user"),
          instructors: roleCount("instructor"),
          admins: roleCount("admin"),
        },
        courses: { total: courses.total, published: courses.published },
        enrollments: courses.enrollments,
        completionRate: courses.enrollments ? round((completions / courses.enrollments) * 100, 1) : 0,
        revenue: {
          total: round(totalRevenue),
          averageOrderValue: paidOrders ? round(totalRevenue / paidOrders) : 0,
          byPaymentMethod: revenueByMethod.map((m) => ({ method: m._id, revenue: round(m.revenue), sales: m.sales })),
        },
        orders: {
          total: totalOrders,
          paid: paidOrders,
          pending: totalOrders - paidOrders,
          // Share of started checkouts that ended in a payment
          conversionRate: totalOrders ? round((paidOrders / totalOrders) * 100, 1) : 0,
        },
        monthly: fillMonths(since, revenueByMonth, (hit) => ({ revenue: round(hit?.revenue), sales: hit?.sales || 0 })),
        signups: fillMonths(since, signupsByMonth, (hit) => ({ signups: hit?.signups || 0 })),
        topCourses: topCourses.map((c) => ({
          courseId: c._id,
          title: c.title,
          instructorName: c.instructorName,
          revenue: round(c.revenue),
          sales: c.sales,
        })),
        topInstructors: topInstructors.map((i) => ({
          instructorId: i._id,
          instructorName: i.instructorName,
          revenue: round(i.revenue),
          sales: i.sales,
          courses: i.courses.length,
        })),
        recentOrders,
      },
    });
  } catch (e) {
    console.log(e);
    res.status(500).json({ success: false, message: "Some error occured!" });
  }
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /admin/users?search=&role=&page=&limit=
const listUsers = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const filter = {};
    if (ROLES.includes(req.query.role)) filter.role = req.query.role;
    const search = String(req.query.search || "").trim().slice(0, 100);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ userName: pattern }, { userEmail: pattern }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .sort({ _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        // Never send password hashes, 2FA secrets or refresh-token hashes to the browser
        .select("userName userEmail role isGoogleUser isTwoFactorEnabled")
        .lean(),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        users: users.map((u) => ({ ...u, joinedAt: u._id.getTimestamp() })),
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (e) {
    console.log(e);
    res.status(500).json({ success: false, message: "Some error occured!" });
  }
};

// PUT /admin/users/:id/role  { role }
const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body || {};

    if (!ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: `Role must be one of: ${ROLES.join(", ")}` });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    // An admin removing their own admin role could leave the platform with no admin at all
    if (String(id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: "You cannot change your own role" });
    }

    const user = await User.findByIdAndUpdate(id, { $set: { role } }, { new: true })
      .select("userName userEmail role")
      .lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // The new role reaches the user's token on their next refresh (it is re-read from the database)
    res.status(200).json({ success: true, message: `Role updated to ${role}`, data: user });
  } catch (e) {
    console.log(e);
    res.status(500).json({ success: false, message: "Some error occured!" });
  }
};

module.exports = { getOverview, listUsers, updateUserRole };
