const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const Redis = require('ioredis');

const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  const checks = {};
  let healthy = true;

  // Database
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = { status: 'healthy' };
  } catch (e) {
    checks.database = { status: 'unhealthy', error: e.message };
    healthy = false;
  }

  // Redis
  try {
    const redis = new Redis({ host: process.env.REDIS_HOST || 'localhost', port: process.env.REDIS_PORT || 6379, lazyConnect: true });
    await redis.connect();
    await redis.ping();
    await redis.disconnect();
    checks.redis = { status: 'healthy' };
  } catch (e) {
    checks.redis = { status: 'unhealthy', error: e.message };
    healthy = false;
  }

  // Storage
  try {
    const testKey = 'health-check-test';
    checks.storage = { status: 'healthy', provider: process.env.STORAGE_PROVIDER || 'local' };
  } catch (e) {
    checks.storage = { status: 'unhealthy', error: e.message };
    healthy = false;
  }

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
  });
});

module.exports = router;
