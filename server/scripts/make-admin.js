// Promotes an existing account to admin. Admins can't sign up through the website on purpose.
// Usage:  npm run make-admin -- someone@example.com
// Docker: docker compose exec server node scripts/make-admin.js someone@example.com
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

const main = async () => {
  const email = (process.argv[2] || "").trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run make-admin -- <email of an existing account>");
    process.exit(1);
  }
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not set");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOneAndUpdate(
    { userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    { $set: { role: "admin" } },
    { new: true }
  );

  if (!user) {
    console.error(`No account found for ${email}. Sign up on the website first, then run this again.`);
    process.exitCode = 1;
  } else {
    console.log(`${user.userName} <${user.userEmail}> is now an admin. Log out and back in to open /admin.`);
  }
  await mongoose.disconnect();
};

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
