const { Readable } = require('stream');
const { PrismaClient } = require('@prisma/client');
const storage = require('../../services/storage');
const prisma = new PrismaClient();

module.exports = async function thumbnailProcessor(job) {
  const { fileId } = job.data.payload || job.data;
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file) return { skipped: true };

  const exists = await storage.exists(file.storagePath);
  if (!exists) return { skipped: true };

  const mime = file.mimeType;
  let thumbnailKey = null;

  try {
    if (mime.startsWith('image/')) {
      const sharp = require('sharp');
      const chunks = [];
      for await (const chunk of storage.getFileStream(file.storagePath)) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      const thumb = await sharp(buffer).resize(256, 256, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
      thumbnailKey = `thumbnails/${file.userId}/${file.id}.jpg`;
      await storage.uploadFromStream(Readable.from(thumb), thumbnailKey);

    } else if (mime === 'application/pdf') {
      // PDF first page as image requires external tools; store placeholder
      thumbnailKey = null;
    } else {
      return { skipped: true, reason: `No thumbnail for ${mime}` };
    }
  } catch (err) {
    return { error: err.message, fileId };
  }

  if (thumbnailKey) {
    await prisma.file.update({ where: { id: fileId }, data: { thumbnailPath: thumbnailKey } });
  }

  return { fileId, thumbnailKey };
};
