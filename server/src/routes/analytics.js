const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const prisma = new PrismaClient();

// Storage breakdown by type
router.get('/storage', auth, async (req, res, next) => {
  try {
    const breakdown = await prisma.$queryRaw`
      SELECT split_part("mimeType", '/', 1) as type, COUNT(*)::int as count, SUM(size)::bigint as total_size
      FROM "File" WHERE "userId" = ${req.userId} AND "isTrashed" = false
      GROUP BY split_part("mimeType", '/', 1) ORDER BY total_size DESC`;
    res.json(breakdown);
  } catch (err) { next(err); }
});

// Upload trends (last 30 days)
router.get('/uploads', auth, async (req, res, next) => {
  try {
    const trends = await prisma.$queryRaw`
      SELECT DATE("createdAt") as date, COUNT(*)::int as count, SUM(size)::bigint as total_size
      FROM "File" WHERE "userId" = ${req.userId} AND "createdAt" > NOW() - INTERVAL '30 days'
      GROUP BY DATE("createdAt") ORDER BY date`;
    res.json(trends);
  } catch (err) { next(err); }
});

// Most downloaded files
router.get('/top-downloads', auth, async (req, res, next) => {
  try {
    const top = await prisma.$queryRaw`
      SELECT f."id", f."originalName", f."mimeType", f."size", COUNT(a.id)::int as downloads
      FROM "File" f JOIN "Activity" a ON a."fileId" = f.id AND a.action = 'download'
      WHERE f."userId" = ${req.userId}
      GROUP BY f.id ORDER BY downloads DESC LIMIT 10`;
    res.json(top);
  } catch (err) { next(err); }
});

// Largest files
router.get('/largest', auth, async (req, res, next) => {
  try {
    const files = await prisma.file.findMany({
      where: { userId: req.userId, isTrashed: false },
      orderBy: { size: 'desc' },
      take: 10,
      select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true }
    });
    res.json(files);
  } catch (err) { next(err); }
});

// Deduplication savings
router.get('/dedup-savings', auth, async (req, res, next) => {
  try {
    const stats = await prisma.$queryRaw`
      SELECT COUNT(*)::int as total_files,
             COUNT(DISTINCT sha256)::int as unique_files,
             SUM(size)::bigint as total_size
      FROM "File" WHERE "userId" = ${req.userId} AND sha256 IS NOT NULL AND "isTrashed" = false`;
    res.json(stats[0] || { total_files: 0, unique_files: 0, total_size: '0' });
  } catch (err) { next(err); }
});

// Active shares
router.get('/shares', auth, async (req, res, next) => {
  try {
    const stats = await prisma.share.aggregate({
      where: { userId: req.userId },
      _count: true,
      _sum: { downloads: true },
    });
    const active = await prisma.share.count({ where: { userId: req.userId, isActive: true } });
    res.json({ total: stats._count, active, totalDownloads: stats._sum.downloads || 0 });
  } catch (err) { next(err); }
});

// Workspace activity (last 7 days)
router.get('/activity-summary', auth, async (req, res, next) => {
  try {
    const summary = await prisma.$queryRaw`
      SELECT action, COUNT(*)::int as count
      FROM "Activity" WHERE "userId" = ${req.userId} AND "createdAt" > NOW() - INTERVAL '7 days'
      GROUP BY action ORDER BY count DESC`;
    res.json(summary);
  } catch (err) { next(err); }
});

module.exports = router;
