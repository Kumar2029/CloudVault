const { Queue } = require('bullmq');

const connection = { host: process.env.REDIS_HOST || 'localhost', port: parseInt(process.env.REDIS_PORT || '6379') };

const thumbnailQueue = new Queue('thumbnails', { connection });
const zipQueue = new Queue('zip-generation', { connection });
const cleanupQueue = new Queue('cleanup', { connection });
const indexingQueue = new Queue('file-indexing', { connection });

module.exports = { thumbnailQueue, zipQueue, cleanupQueue, indexingQueue, connection };
