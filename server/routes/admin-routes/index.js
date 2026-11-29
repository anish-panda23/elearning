const express = require("express");
const authenticate = require("../../middleware/auth-middleware");
const { authorize } = require("../../middleware/authorize");
const { getOverview, listUsers, updateUserRole } = require("../../controllers/admin-controller/index");

const router = express.Router();

// Every admin endpoint needs a valid token AND the admin role
router.use(authenticate, authorize("admin"));

router.get("/overview", getOverview);
router.get("/users", listUsers);
router.put("/users/:id/role", updateUserRole);

module.exports = router;
