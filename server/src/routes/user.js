const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const prisma = new PrismaClient();

// Get profile
router.get('/profile', auth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { id: true, email: true, name: true, storageUsed: true, storageLimit: true, createdAt: true } });
    res.json(user);
  } catch (err) { next(err); }
});

// Update profile
router.patch('/profile', auth, async (req, res, next) => {
  try {
    const { name } = req.body;
    const user = await prisma.user.update({ where: { id: req.userId }, data: { name }, select: { id: true, email: true, name: true } });
    res.json(user);
  } catch (err) { next(err); }
});

// Get activity log
router.get('/activity', auth, async (req, res, next) => {
  try {
    const activities = await prisma.activity.findMany({ where: { userId: req.userId }, include: { file: { select: { originalName: true } } }, orderBy: { createdAt: 'desc' }, take: 50 });
    res.json(activities);
  } catch (err) { next(err); }
});

// Storage breakdown
router.get('/storage', auth, async (req, res, next) => {
  try {
    const files = await prisma.file.findMany({ where: { userId: req.userId, isTrashed: false }, select: { mimeType: true, size: true } });
    const breakdown = {};
    files.forEach(f => {
      const type = f.mimeType.split('/')[0];
      breakdown[type] = (breakdown[type] || BigInt(0)) + f.size;
    });
    const result = Object.entries(breakdown).map(([type, size]) => ({ type, size: size.toString() }));
    res.json(result);
  } catch (err) { next(err); }
});

module.exports = router;
