require('dotenv').config();
const { Worker } = require('bullmq');
const retryPolicies = require('./retryPolicies');
const handlers = require('../events/handlers');

const connection = { host: process.env.REDIS_HOST || 'localhost', port: parseInt(process.env.REDIS_PORT || '6379') };

// File processing worker (thumbnails, metadata extraction)
const fileProcessing = new Worker('file-processing', async (job) => {
  const { event, payload } = job.data;
  const handler = handlers[event];
  if (handler) return handler(payload);
}, { connection, concurrency: 3, ...retryPolicies.default });

// Media processing worker (preview generation)
const mediaProcessing = new Worker('media-processing', async (job) => {
  const { event, payload } = job.data;
  const handler = handlers[event];
  if (handler) return handler(payload);
}, { connection, concurrency: 2, ...retryPolicies.media });

// Cleanup worker (trash purge, orphan removal)
const fileCleanup = new Worker('file-cleanup', async (job) => {
  const { event, payload } = job.data;
  const handler = handlers[event];
  if (handler) return handler(payload);
}, { connection, concurrency: 1, ...retryPolicies.cleanup });

// Notification worker
const notifications = new Worker('notifications', async (job) => {
  const { event, payload } = job.data;
  // Future: email, push notifications
  return { event, delivered: true };
}, { connection, concurrency: 5, ...retryPolicies.default });

const workers = [fileProcessing, mediaProcessing, fileCleanup, notifications];

workers.forEach(w => {
  w.on('completed', (job) => console.log(`[${w.name}] ✓ ${job.name} (${job.id})`));
  w.on('failed', (job, err) => console.error(`[${w.name}] ✗ ${job?.name} (${job?.id}):`, err.message));
});

console.log(`Workers started: ${workers.map(w => w.name).join(', ')}`);

process.on('SIGTERM', async () => {
  await Promise.all(workers.map(w => w.close()));
  process.exit(0);
});
