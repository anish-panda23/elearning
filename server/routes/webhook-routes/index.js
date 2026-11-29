const express = require("express");
const { handlePaypalWebhook, handleStripeWebhook } = require("../../controllers/webhook-controller/index");

const router = express.Router();

// No JWT here: each provider authenticates with a signature that the controller verifies
router.post("/paypal", handlePaypalWebhook);
// app.js gives this path the raw request body, which Stripe's signature check needs
router.post("/stripe", handleStripeWebhook);

module.exports = router;
