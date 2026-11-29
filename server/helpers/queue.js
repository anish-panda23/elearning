const { Queue, Worker } = require("bullmq");
const { redis, connectRedis, isRedisReady } = require("./redis");
const { sendMail } = require("./mailer");
const { renderEmail } = require("./email-templates");
const { buildCertificatePdf } = require("./certificate-pdf");

const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: 100,
  removeOnFail: 500, // failed jobs are kept for inspection (acts as a dead-letter set)
};

let emailQueue = null;
let certQueue = null;

// Sends one templated email; `to` is taken out so the template only sees display data
const templatedEmail = (type) => async ({ to, ...data }) => {
  if (!to) return null; // e.g. a legacy order without an email address: nothing to send
  const { subject, html } = renderEmail(type, data);
  return sendMail({ to, subject, html });
};

// Every job type the email-notifications queue understands, keyed by job name
const emailHandlers = {
  welcome: templatedEmail("welcome"),
  receipt: templatedEmail("receipt"),
  instructorSale: templatedEmail("instructorSale"),
};

const certificateHandler = async (cert) => {
  const pdf = await buildCertificatePdf(cert);
  const { subject, html } = renderEmail("certificate", cert);
  return sendMail({
    to: cert.email,
    subject,
    html,
    attachments: [{ filename: `certificate-${cert.certificateId}.pdf`, content: pdf }],
  });
};

const runEmailJob = (name, data) => {
  const handler = emailHandlers[name];
  if (!handler) throw new Error(`No handler for email job "${name}"`);
  return handler(data);
};

const initQueues = async () => {
  if (!(await connectRedis())) {
    console.log("Redis offline -> background jobs run inline (no queue)");
    return;
  }
  const connection = redis.duplicate({ maxRetriesPerRequest: null });
  emailQueue = new Queue("email-notifications", { connection, defaultJobOptions: JOB_OPTIONS });
  certQueue = new Queue("certificate-generation", { connection, defaultJobOptions: JOB_OPTIONS });

  const workerFor = (name, process) => {
    const worker = new Worker(name, process, { connection: connection.duplicate() });
    worker.on("failed", (job, err) =>
      console.error(`[queue:${name}] job ${job?.name}#${job?.id} failed (attempt ${job?.attemptsMade}):`, err.message)
    );
    return worker;
  };
  workerFor("email-notifications", (job) => runEmailJob(job.name, job.data));
  workerFor("certificate-generation", (job) => certificateHandler(job.data));
  console.log("BullMQ queues and workers started");
};

// Enqueue when Redis is up; otherwise run in the background without blocking the response.
const dispatch = (queue, name, handler, data) => {
  if (queue && isRedisReady()) {
    return queue.add(name, data).catch((e) => console.error(`enqueue ${name} failed:`, e.message));
  }
  Promise.resolve()
    .then(() => handler(data))
    .catch((e) => console.error(`${name} job failed:`, e.message));
};

const sendEmail = (name, data) => dispatch(emailQueue, name, (d) => runEmailJob(name, d), data);

const sendWelcomeEmail = ({ email, userName, role }) => sendEmail("welcome", { to: email, userName, role });

const sendReceiptEmail = ({ email, ...data }) => sendEmail("receipt", { to: email, ...data });

const sendInstructorSaleEmail = ({ email, ...data }) => sendEmail("instructorSale", { to: email, ...data });

const sendCertificateEmail = (data) => dispatch(certQueue, "certificate", certificateHandler, data);

module.exports = {
  initQueues,
  sendWelcomeEmail,
  sendReceiptEmail,
  sendInstructorSaleEmail,
  sendCertificateEmail,
};
