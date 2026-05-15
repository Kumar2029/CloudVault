const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const storage = require('../services/storage');
const prisma = new PrismaClient();

// Create share link
router.post('/', auth, async (req, res, next) => {
  try {
    const { fileId, password, permission, expiresIn } = req.body;
    const file = await prisma.file.findFirst({ where: { id: fileId, userId: req.userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    const token = uuidv4();
    const data = { fileId, userId: req.userId, token, permission: permission || 'view' };
    if (password) data.password = await bcrypt.hash(password, 10);
    if (expiresIn) data.expiresAt = new Date(Date.now() + expiresIn * 3600000);

    const share = await prisma.share.create({ data });
    await prisma.activity.create({ data: { action: 'share', fileId, userId: req.userId, details: `Shared with token ${token}` } });
    res.status(201).json(share);
  } catch (err) { next(err); }
});

// List my shares
router.get('/', auth, async (req, res, next) => {
  try {
    const shares = await prisma.share.findMany({ where: { userId: req.userId }, include: { file: true }, orderBy: { createdAt: 'desc' } });
    res.json(shares);
  } catch (err) { next(err); }
});

// Access shared file (public)
router.get('/public/:token', async (req, res, next) => {
  try {
    const share = await prisma.share.findUnique({ where: { token: req.params.token }, include: { file: true } });
    if (!share || !share.isActive) return res.status(404).json({ error: 'Share not found' });
    if (share.expiresAt && share.expiresAt < new Date()) return res.status(410).json({ error: 'Link expired' });
    if (share.password) return res.json({ requiresPassword: true, fileName: share.file.originalName, fileSize: share.file.size });

    res.json({ fileName: share.file.originalName, fileSize: share.file.size, mimeType: share.file.mimeType, permission: share.permission });
  } catch (err) { next(err); }
});

// Download shared file (public)
router.post('/public/:token/download', async (req, res, next) => {
  try {
    const share = await prisma.share.findUnique({ where: { token: req.params.token }, include: { file: true } });
    if (!share || !share.isActive) return res.status(404).json({ error: 'Share not found' });
    if (share.expiresAt && share.expiresAt < new Date()) return res.status(410).json({ error: 'Link expired' });
    if (share.password) {
      const { password } = req.body;
      if (!password || !(await bcrypt.compare(password, share.password))) return res.status(401).json({ error: 'Invalid password' });
    }

    const exists = await storage.exists(share.file.storagePath);
    if (!exists) return res.status(404).json({ error: 'File not found on disk' });

    await prisma.share.update({ where: { id: share.id }, data: { downloads: { increment: 1 } } });

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(share.file.originalName)}"`);
    res.setHeader('Content-Type', share.file.mimeType);
    res.setHeader('Content-Length', share.file.size.toString());
    storage.getFileStream(share.file.storagePath).pipe(res);
  } catch (err) { next(err); }
});

// Revoke share
router.delete('/:id', auth, async (req, res, next) => {
  try {
    const share = await prisma.share.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!share) return res.status(404).json({ error: 'Share not found' });

    await prisma.share.update({ where: { id: share.id }, data: { isActive: false } });
    res.json({ message: 'Share revoked' });
  } catch (err) { next(err); }
});

module.exports = router;
