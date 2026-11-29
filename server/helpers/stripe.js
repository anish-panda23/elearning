const Stripe = require("stripe");

// Created lazily so tests can swap the env (or mock this module) and so the server boots without keys
let client = null;

const isStripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY);

const getStripe = () => {
  if (!isStripeConfigured()) return null;
  if (!client) client = Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
};

// Stripe works in the smallest currency unit: $49.99 -> 4999 cents
const toCents = (amount) => Math.round(Number(amount || 0) * 100);

module.exports = { getStripe, isStripeConfigured, toCents };
