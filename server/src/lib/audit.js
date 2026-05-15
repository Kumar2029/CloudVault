const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function audit(req, { action, targetResource, targetId, oldValue, newValue }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: req.userId || null,
        action,
        targetResource,
        targetId,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
        userAgent: req.headers['user-agent'] || null,
        oldValue: oldValue || undefined,
        newValue: newValue || undefined,
      }
    });
  } catch {} // Never fail the request due to audit logging
}

module.exports = { audit };
