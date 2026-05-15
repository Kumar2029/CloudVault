const path = require('path');
const fs = require('fs');
const storage = require('../../services/storage');

module.exports = async function thumbnailProcessor(job) {
  const { fileId, storagePath, mimeType } = job.data;

  // Only process images
  if (!mimeType.startsWith('image/')) return { skipped: true };

  const exists = await storage.exists(storagePath);
  if (!exists) return { error: 'File not found' };

  // For now, mark as processed. In production, use sharp to resize.
  // const sharp = require('sharp');
  // const thumbPath = storagePath.replace(/(\.\w+)$/, '_thumb$1');
  // const stream = storage.getFileStream(storagePath);
  // await sharp().resize(200, 200, { fit: 'cover' }).toFile(thumbPath);

  return { fileId, status: 'processed' };
};
