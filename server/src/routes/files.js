const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const archiver = require('archiver');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const { fileValidation, uploadRateLimit } = require('../middleware/security');
const storage = require('../services/storage');
const prisma = new PrismaClient();

// Use memory storage — storage provider handles persistence
// Large files (>5MB) should use chunked upload API instead
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

async function findUserFile(id, userId) {
  return prisma.file.findFirst({ where: { id, userId } });
}

// Upload files
router.post('/upload', auth, uploadRateLimit, upload.array('files', 20), fileValidation, async (req, res, next) => {
  try {
    const { folderId } = req.body;
    const files = [];

    for (const f of req.files) {
      const sha256 = crypto.createHash('sha256').update(f.buffer).digest('hex');
      const { storagePath } = await storage.upload(f, { userId: req.userId, folderId: folderId || null });

      // Check for existing file with same name in same folder (versioning)
      const existing = await prisma.file.findFirst({
        where: { userId: req.userId, originalName: f.originalname, folderId: folderId || null, isTrashed: false }
      });

      let file;
      if (existing) {
        // Save current as version
        await prisma.fileVersion.create({
          data: { fileId: existing.id, version: existing.version, storagePath: existing.storagePath, size: existing.size, sha256: existing.sha256 }
        });
        // Update file to new version
        file = await prisma.file.update({
          where: { id: existing.id },
          data: { storagePath, size: f.size, sha256, version: existing.version + 1, name: path.basename(storagePath) }
        });
      } else {
        file = await prisma.file.create({
          data: { name: path.basename(storagePath), originalName: f.originalname, mimeType: f.mimetype, size: f.size, storagePath, sha256, folderId: folderId || null, userId: req.userId }
        });
      }
      files.push(file);
    }

    const totalSize = req.files.reduce((sum, f) => sum + f.size, 0);
    await prisma.user.update({ where: { id: req.userId }, data: { storageUsed: { increment: totalSize } } });
    await prisma.activity.create({ data: { action: 'upload', userId: req.userId, details: `Uploaded ${files.length} file(s)` } });

    // Dispatch events for async processing (metadata extraction, thumbnails)
    const eventBus = require('../events/emitters/eventBus');
    for (const file of files) {
      eventBus.dispatch('file.uploaded', { fileId: file.id, userId: req.userId, mimeType: file.mimeType, storagePath: file.storagePath });
    }

    res.status(201).json(files);
  } catch (err) { next(err); }
});

// Check for duplicates by hash
router.get('/duplicates', auth, async (req, res, next) => {
  try {
    const dupes = await prisma.$queryRaw`
      SELECT sha256, COUNT(*)::int as count, array_agg("originalName") as files
      FROM "File" WHERE "userId" = ${req.userId} AND sha256 IS NOT NULL AND "isTrashed" = false
      GROUP BY sha256 HAVING COUNT(*) > 1`;
    res.json(dupes);
  } catch (err) { next(err); }
});

// Verify file integrity
router.get('/:id/integrity', auth, async (req, res, next) => {
  try {
    const file = await findUserFile(req.params.id, req.userId);
    if (!file || !file.sha256) return res.status(404).json({ error: 'File not found or no hash' });

    const exists = await storage.exists(file.storagePath);
    if (!exists) return res.json({ valid: false, reason: 'File missing from storage' });

    const hash = crypto.createHash('sha256');
    const stream = storage.getFileStream(file.storagePath);
    for await (const chunk of stream) hash.update(chunk);
    const computed = hash.digest('hex');

    res.json({ valid: computed === file.sha256, stored: file.sha256, computed });
  } catch (err) { next(err); }
});

// List files
router.get('/', auth, async (req, res, next) => {
  try {
    const { folderId, search, sort = 'createdAt', order = 'desc', favorites, trashed } = req.query;
    const where = { userId: req.userId };

    if (trashed === 'true') where.isTrashed = true;
    else where.isTrashed = false;
    if (folderId) where.folderId = folderId;
    else if (!trashed && !search && !favorites) where.folderId = null;
    if (favorites === 'true') where.isFavorite = true;
    if (search) where.originalName = { contains: search, mode: 'insensitive' };

    const files = await prisma.file.findMany({ where, orderBy: { [sort]: order } });
    res.json(files);
  } catch (err) { next(err); }
});

// Get thumbnail
router.get('/:id/thumbnail', auth, async (req, res, next) => {
  try {
    const file = await findUserFile(req.params.id, req.userId);
    if (!file || !file.thumbnailPath) return res.status(404).json({ error: 'No thumbnail' });
    const exists = await storage.exists(file.thumbnailPath);
    if (!exists) return res.status(404).json({ error: 'Thumbnail missing' });
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    storage.getFileStream(file.thumbnailPath).pipe(res);
  } catch (err) { next(err); }
});

// Preview file (stream with range support)
router.get('/:id/preview', async (req, res, next) => {
  try {
    let userId;
    const header = req.headers.authorization;
    const queryToken = req.query.token;

    if (header && header.startsWith('Bearer ')) {
      userId = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET).userId;
    } else if (queryToken) {
      userId = jwt.verify(queryToken, process.env.JWT_SECRET).userId;
    } else {
      return res.status(401).json({ error: 'Access denied' });
    }

    const file = await prisma.file.findFirst({ where: { id: req.params.id, userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    const exists = await storage.exists(file.storagePath);
    if (!exists) return res.status(404).json({ error: 'File not found on disk' });

    const fileSize = Number(file.size);
    const range = req.headers.range;

    if (range && file.mimeType.startsWith('video')) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 1024 * 1024, fileSize - 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', end - start + 1);
      res.setHeader('Content-Type', file.mimeType);
      storage.getFileStream(file.storagePath, { start, end }).pipe(res);
    } else {
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Length', fileSize);
      res.setHeader('Content-Disposition', 'inline');
      storage.getFileStream(file.storagePath).pipe(res);
    }
  } catch (err) { next(err); }
});

// Download file
router.get('/:id/download', async (req, res, next) => {
  try {
    let userId;
    const header = req.headers.authorization;
    const queryToken = req.query.token;

    if (header && header.startsWith('Bearer ')) {
      userId = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET).userId;
    } else if (queryToken) {
      userId = jwt.verify(queryToken, process.env.JWT_SECRET).userId;
    } else {
      return res.status(401).json({ error: 'Access denied' });
    }

    const file = await prisma.file.findFirst({ where: { id: req.params.id, userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    const exists = await storage.exists(file.storagePath);
    if (!exists) return res.status(404).json({ error: 'File not found on disk' });

    await prisma.activity.create({ data: { action: 'download', fileId: file.id, userId } });

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.originalName)}"`);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', file.size.toString());
    storage.getFileStream(file.storagePath).pipe(res);
  } catch (err) { next(err); }
});

// Bulk download as zip
router.post('/download-bulk', auth, async (req, res, next) => {
  try {
    const { fileIds } = req.body;
    const files = await prisma.file.findMany({ where: { id: { in: fileIds }, userId: req.userId } });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename=files.zip');

    const archive = archiver('zip');
    archive.pipe(res);
    for (const f of files) {
      if (await storage.exists(f.storagePath)) {
        archive.append(storage.getFileStream(f.storagePath), { name: f.originalName });
      }
    }
    await archive.finalize();
  } catch (err) { next(err); }
});

// Rename
router.patch('/:id/rename', auth, async (req, res, next) => {
  try {
    const { name } = req.body;
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({ where: { id: file.id }, data: { originalName: name } });
    await prisma.activity.create({ data: { action: 'rename', fileId: file.id, userId: req.userId, details: `Renamed to ${name}` } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Move
router.patch('/:id/move', auth, async (req, res, next) => {
  try {
    const { folderId } = req.body;
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({ where: { id: file.id }, data: { folderId: folderId || null } });
    await prisma.activity.create({ data: { action: 'move', fileId: file.id, userId: req.userId } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Toggle favorite
router.patch('/:id/favorite', auth, async (req, res, next) => {
  try {
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({ where: { id: file.id }, data: { isFavorite: !file.isFavorite } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Tags
router.patch('/:id/tags', auth, async (req, res, next) => {
  try {
    const { tags } = req.body;
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({ where: { id: file.id }, data: { tags } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Trash
router.patch('/:id/trash', auth, async (req, res, next) => {
  try {
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({ where: { id: file.id }, data: { isTrashed: true, trashedAt: new Date() } });
    await prisma.activity.create({ data: { action: 'delete', fileId: file.id, userId: req.userId } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Restore
router.patch('/:id/restore', auth, async (req, res, next) => {
  try {
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({ where: { id: file.id }, data: { isTrashed: false, trashedAt: null } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Permanent delete
router.delete('/:id', auth, async (req, res, next) => {
  try {
    const file = await findUserFile(req.params.id, req.userId);
    if (!file) return res.status(404).json({ error: 'File not found' });

    await storage.delete(file.storagePath);
    await prisma.file.delete({ where: { id: file.id } });
    await prisma.user.update({ where: { id: req.userId }, data: { storageUsed: { decrement: file.size } } });
    res.json({ message: 'Deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
