const { PrismaClient } = require('@prisma/client');
const storage = require('../../services/storage');
const prisma = new PrismaClient();

module.exports = async function cleanupProcessor(job) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  let deleted = 0;

  // Auto-purge trashed files older than 30 days
  const trashedFiles = await prisma.file.findMany({
    where: { isTrashed: true, trashedAt: { lt: thirtyDaysAgo } }
  });

  for (const file of trashedFiles) {
    await storage.delete(file.storagePath);
    await prisma.user.update({ where: { id: file.userId }, data: { storageUsed: { decrement: file.size } } });
    await prisma.file.delete({ where: { id: file.id } });
    deleted++;
  }

  // Clean expired upload sessions
  const expiredSessions = await prisma.uploadSession.findMany({
    where: { status: 'pending', createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
  });

  for (const session of expiredSessions) {
    await prisma.uploadSession.update({ where: { id: session.id }, data: { status: 'expired' } });
  }

  return { deletedFiles: deleted, expiredSessions: expiredSessions.length };
};
