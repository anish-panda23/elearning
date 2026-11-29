// HTML email templates. Every value that comes from users (names, course titles) is escaped,
// so a course called "<script>" can't inject markup into someone's inbox.

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const appUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");

const formatMoney = (amount) => `$${Number(amount || 0).toFixed(2)}`;

const button = (href, label) =>
  `<p style="margin:24px 0"><a href="${href}" style="background:#4f46e5;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(label)}</a></p>`;

// One shared layout keeps every email consistent
const layout = (title, body) => `<!doctype html>
<html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;padding:32px">
      <tr><td>
        <p style="margin:0 0 16px;font-size:13px;color:#6366f1;font-weight:700;letter-spacing:.05em">E-LEARNING</p>
        <h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(title)}</h1>
        ${body}
        <p style="margin:32px 0 0;font-size:12px;color:#94a3b8">You received this email because you have an account on E-Learning.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

const templates = {
  welcome: ({ userName, role }) => ({
    subject: "Welcome to E-Learning",
    html: layout(
      `Welcome, ${userName}!`,
      role === "instructor"
        ? `<p>Your instructor account is ready. Create your first course and start teaching.</p>${button(`${appUrl()}/instructor`, "Open instructor studio")}`
        : `<p>Your account is ready. Browse the catalog and start learning today.</p>${button(`${appUrl()}/courses`, "Browse courses")}`
    ),
  }),

  receipt: ({ orderId, courseTitle, amount, paymentMethod }) => ({
    subject: `Your receipt for ${courseTitle}`,
    html: layout(
      "Thanks for your purchase!",
      `<p>Your enrollment in <b>${escapeHtml(courseTitle)}</b> is confirmed.</p>
       <table cellpadding="6" style="font-size:14px;border-collapse:collapse">
         <tr><td style="color:#64748b">Order</td><td>${escapeHtml(orderId)}</td></tr>
         <tr><td style="color:#64748b">Amount</td><td>${formatMoney(amount)}</td></tr>
         ${paymentMethod ? `<tr><td style="color:#64748b">Paid with</td><td>${escapeHtml(paymentMethod)}</td></tr>` : ""}
       </table>
       ${button(`${appUrl()}/student-courses`, "Start learning")}`
    ),
  }),

  instructorSale: ({ instructorName, studentName, courseTitle, amount }) => ({
    subject: `New enrollment in ${courseTitle}`,
    html: layout(
      "You have a new student",
      `<p>Hi ${escapeHtml(instructorName)},</p>
       <p><b>${escapeHtml(studentName)}</b> just enrolled in <b>${escapeHtml(courseTitle)}</b> (${formatMoney(amount)}).</p>
       ${button(`${appUrl()}/instructor`, "View your dashboard")}`
    ),
  }),

  certificate: ({ userName, courseTitle }) => ({
    subject: `Your certificate for ${courseTitle}`,
    html: layout(
      `Congratulations, ${userName}!`,
      `<p>You completed <b>${escapeHtml(courseTitle)}</b>. Your certificate is attached to this email.</p>`
    ),
  }),
};

const renderEmail = (type, data) => {
  const template = templates[type];
  if (!template) throw new Error(`Unknown email template: ${type}`);
  return template(data);
};

module.exports = { renderEmail, escapeHtml };
