const { PrismaClient } = require('@prisma/client');
const storage = require('../../services/storage');
const prisma = new PrismaClient();

module.exports = async function ocrProcessor(job) {
  const { fileId } = job.data.payload || job.data;
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file) return { skipped: true };

  const exists = await storage.exists(file.storagePath);
  if (!exists) return { skipped: true };

  let text = null;
  const mime = file.mimeType;

  try {
    if (mime === 'application/pdf') {
      const pdfParse = require('pdf-parse');
      const chunks = [];
      for await (const chunk of storage.getFileStream(file.storagePath)) chunks.push(chunk);
      const data = await pdfParse(Buffer.concat(chunks));
      text = data.text?.slice(0, 100000) || null;
    } else if (mime.startsWith('image/')) {
      const { createWorker } = require('tesseract.js');
      const chunks = [];
      for await (const chunk of storage.getFileStream(file.storagePath)) chunks.push(chunk);
      const worker = await createWorker('eng');
      const { data } = await worker.recognize(Buffer.concat(chunks));
      text = data.text?.slice(0, 100000) || null;
      await worker.terminate();
    } else if (mime === 'text/plain' || mime === 'text/markdown' || mime === 'text/csv') {
      const chunks = [];
      for await (const chunk of storage.getFileStream(file.storagePath)) chunks.push(chunk);
      text = Buffer.concat(chunks).toString('utf-8').slice(0, 100000);
    } else {
      return { skipped: true, reason: `Unsupported: ${mime}` };
    }
  } catch (err) {
    return { error: err.message, fileId };
  }

  if (text) {
    await prisma.fileMetadata.upsert({
      where: { fileId },
      create: { fileId, extractedText: text },
      update: { extractedText: text },
    });
    await prisma.$executeRaw`
      UPDATE "FileMetadata" SET "searchContent" = to_tsvector('english', ${text})
      WHERE "fileId" = ${fileId}`;
  }

  return { fileId, textLength: text?.length || 0 };
};
