const router = require('express').Router();
const multer = require('multer');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { PassThrough } = require('stream');
const { v4: uuidv4 } = require('uuid');
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const { sanitizeFilename, BLOCKED_EXTENSIONS } = require('../middleware/security');
const storage = require('../services/storage');
const prisma = new PrismaClient();

const CHUNK_DIR = process.env.CHUNK_DIR || path.join(__dirname, '..', '..', 'temp', 'chunks');
const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024; // 5GB

const chunkUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: CHUNK_SIZE + 1024 } });

// Initiate upload
router.post('/initiate', auth, async (req, res, next) => {
  try {
    const { filename, fileSize, mimeType, folderId } = req.body;
    if (!filename || !fileSize || !mimeType) return res.status(400).json({ error: 'filename, fileSize, mimeType required' });
    if (fileSize > MAX_FILE_SIZE) return res.status(400).json({ error: 'File exceeds maximum size (5GB)' });

    const ext = path.extname(filename).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) return res.status(400).json({ error: `File type ${ext} is not allowed` });

    const safeName = sanitizeFilename(filename);

    const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);
    const session = await prisma.uploadSession.create({
      data: { userId: req.userId, filename: safeName, totalChunks, fileSize: BigInt(fileSize), mimeType, folderId: folderId || null }
    });

    const chunkPath = path.join(CHUNK_DIR, session.id);
    await fsp.mkdir(chunkPath, { recursive: true });

    res.status(201).json({ uploadId: session.id, chunkSize: CHUNK_SIZE, totalChunks });
  } catch (err) { next(err); }
});

// Upload chunk
router.post('/:uploadId/chunk', auth, chunkUpload.single('chunk'), async (req, res, next) => {
  try {
    const { uploadId } = req.params;
    const chunkIndex = parseInt(req.body.chunkIndex);
    if (isNaN(chunkIndex)) return res.status(400).json({ error: 'chunkIndex required' });

    const session = await prisma.uploadSession.findFirst({ where: { id: uploadId, userId: req.userId, status: 'pending' } });
    if (!session) return res.status(404).json({ error: 'Upload session not found' });
    if (chunkIndex >= session.totalChunks) return res.status(400).json({ error: 'Invalid chunk index' });

    const chunkPath = path.join(CHUNK_DIR, uploadId, `${chunkIndex}`);
    await fsp.writeFile(chunkPath, req.file.buffer);

    const updatedChunks = [...new Set([...session.uploadedChunks, chunkIndex])].sort((a, b) => a - b);
    await prisma.uploadSession.update({ where: { id: uploadId }, data: { uploadedChunks: updatedChunks } });

    res.json({ chunkIndex, uploaded: updatedChunks.length, total: session.totalChunks });
  } catch (err) { next(err); }
});

// Complete upload — merge chunks with streaming
router.post('/:uploadId/complete', auth, async (req, res, next) => {
  try {
    const { uploadId } = req.params;
    const session = await prisma.uploadSession.findFirst({ where: { id: uploadId, userId: req.userId, status: 'pending' } });
    if (!session) return res.status(404).json({ error: 'Upload session not found' });

    if (session.uploadedChunks.length !== session.totalChunks) {
      return res.status(400).json({ error: 'Not all chunks uploaded', missing: session.totalChunks - session.uploadedChunks.length });
    }

    // Merge chunks via stream + compute SHA256
    const ext = path.extname(session.filename);
    const storageName = `${uuidv4()}${ext}`;
    const dir = session.folderId ? `${req.userId}/${session.folderId}` : req.userId;
    const storagePath = `${dir}/${storageName}`;

    const hash = crypto.createHash('sha256');
    const passthrough = new PassThrough();

    passthrough.on('data', chunk => hash.update(chunk));

    const uploadPromise = storage.uploadFromStream(passthrough, storagePath);

    // Pipe chunks sequentially
    for (let i = 0; i < session.totalChunks; i++) {
      const chunkPath = path.join(CHUNK_DIR, uploadId, `${i}`);
      const data = await fsp.readFile(chunkPath);
      passthrough.write(data);
    }
    passthrough.end();
    await uploadPromise;

    const sha256 = hash.digest('hex');

    // Create file record
    const file = await prisma.file.create({
      data: {
        name: storageName,
        originalName: session.filename,
        mimeType: session.mimeType,
        size: session.fileSize,
        storagePath,
        sha256,
        folderId: session.folderId,
        userId: req.userId
      }
    });

    await prisma.user.update({ where: { id: req.userId }, data: { storageUsed: { increment: session.fileSize } } });
    await prisma.uploadSession.update({ where: { id: uploadId }, data: { status: 'completed', completedAt: new Date(), checksum: sha256 } });
    await prisma.activity.create({ data: { action: 'upload', fileId: file.id, userId: req.userId, details: `Uploaded ${session.filename}` } });

    // Cleanup chunks
    await fsp.rm(path.join(CHUNK_DIR, uploadId), { recursive: true, force: true });

    res.json(file);
  } catch (err) { next(err); }
});

// Get upload status (for resume)
router.get('/:uploadId/status', auth, async (req, res, next) => {
  try {
    const session = await prisma.uploadSession.findFirst({ where: { id: req.params.uploadId, userId: req.userId } });
    if (!session) return res.status(404).json({ error: 'Upload session not found' });

    res.json({ uploadId: session.id, status: session.status, uploadedChunks: session.uploadedChunks, totalChunks: session.totalChunks, fileSize: session.fileSize });
  } catch (err) { next(err); }
});

module.exports = router;
