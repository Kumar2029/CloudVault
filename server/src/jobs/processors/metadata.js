const { PrismaClient } = require('@prisma/client');
const storage = require('../../services/storage');
const prisma = new PrismaClient();

async function extractImageMetadata(fileStream) {
  const sharp = require('sharp');
  const chunks = [];
  for await (const chunk of fileStream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  const img = sharp(buffer);
  const meta = await img.metadata();
  return {
    width: meta.width,
    height: meta.height,
    codec: meta.format,
    metadata: { orientation: meta.orientation, space: meta.space, channels: meta.channels, density: meta.density }
  };
}

async function extractPdfMetadata(fileStream) {
  const pdfParse = require('pdf-parse');
  const chunks = [];
  for await (const chunk of fileStream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  const data = await pdfParse(buffer);
  return {
    pageCount: data.numpages,
    author: data.info?.Author || null,
    extractedText: data.text?.slice(0, 50000) || null,
    metadata: { title: data.info?.Title, creator: data.info?.Creator, creationDate: data.info?.CreationDate }
  };
}

async function extractAudioMetadata(fileStream) {
  const mm = require('music-metadata');
  const chunks = [];
  for await (const chunk of fileStream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  const meta = await mm.parseBuffer(buffer);
  return {
    duration: meta.format.duration || null,
    bitrate: meta.format.bitrate || null,
    codec: meta.format.codec || null,
    author: meta.common.artist || null,
    metadata: { album: meta.common.album, title: meta.common.title, genre: meta.common.genre?.[0] }
  };
}

module.exports = async function metadataProcessor(job) {
  const { fileId } = job.data.payload || job.data;
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file) return { skipped: true, reason: 'File not found' };

  const exists = await storage.exists(file.storagePath);
  if (!exists) return { skipped: true, reason: 'File missing from storage' };

  let extracted = {};
  const mime = file.mimeType;

  try {
    if (mime.startsWith('image/')) {
      const stream = storage.getFileStream(file.storagePath);
      extracted = await extractImageMetadata(stream);
    } else if (mime === 'application/pdf') {
      const stream = storage.getFileStream(file.storagePath);
      extracted = await extractPdfMetadata(stream);
    } else if (mime.startsWith('audio/')) {
      const stream = storage.getFileStream(file.storagePath);
      extracted = await extractAudioMetadata(stream);
    } else {
      return { skipped: true, reason: `Unsupported type: ${mime}` };
    }
  } catch (err) {
    return { error: err.message, fileId };
  }

  await prisma.fileMetadata.upsert({
    where: { fileId },
    create: { fileId, ...extracted },
    update: extracted,
  });

  // Update searchContent tsvector if text was extracted
  if (extracted.extractedText) {
    await prisma.$executeRaw`
      UPDATE "FileMetadata" SET "searchContent" = to_tsvector('english', ${extracted.extractedText})
      WHERE "fileId" = ${fileId}`;
  }

  return { fileId, extracted: Object.keys(extracted) };
};
