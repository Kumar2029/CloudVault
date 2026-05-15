const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const storage = require('../services/storage');
const prisma = new PrismaClient();

// Get version history
router.get('/:fileId/versions', auth, async (req, res, next) => {
  try {
    const file = await prisma.file.findFirst({ where: { id: req.params.fileId, userId: req.userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    const versions = await prisma.fileVersion.findMany({
      where: { fileId: file.id }, orderBy: { version: 'desc' }
    });
    res.json({ current: file.version, versions });
  } catch (err) { next(err); }
});

// Restore a specific version
router.post('/:fileId/versions/:versionId/restore', auth, async (req, res, next) => {
  try {
    const file = await prisma.file.findFirst({ where: { id: req.params.fileId, userId: req.userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    const ver = await prisma.fileVersion.findFirst({ where: { id: req.params.versionId, fileId: file.id } });
    if (!ver) return res.status(404).json({ error: 'Version not found' });

    const exists = await storage.exists(ver.storagePath);
    if (!exists) return res.status(404).json({ error: 'Version file missing from storage' });

    // Save current as a version
    await prisma.fileVersion.create({
      data: { fileId: file.id, version: file.version, storagePath: file.storagePath, size: file.size, sha256: file.sha256 }
    });

    // Restore old version as current
    const updated = await prisma.file.update({
      where: { id: file.id },
      data: { storagePath: ver.storagePath, size: ver.size, sha256: ver.sha256, version: file.version + 1 }
    });

    await prisma.activity.create({ data: { action: 'restore', fileId: file.id, userId: req.userId, details: `Restored to version ${ver.version}` } });
    res.json(updated);
  } catch (err) { next(err); }
});

module.exports = router;
