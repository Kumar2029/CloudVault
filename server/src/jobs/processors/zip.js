const archiver = require('archiver');
const fs = require('fs');
const path = require('path');
const fsp = require('fs/promises');
const storage = require('../../services/storage');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

module.exports = async function zipProcessor(job) {
  const { fileIds, userId, outputPath } = job.data;

  const files = await prisma.file.findMany({ where: { id: { in: fileIds }, userId } });
  const zipDir = path.dirname(outputPath);
  await fsp.mkdir(zipDir, { recursive: true });

  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath);
    const archive = archiver('zip');

    output.on('close', () => resolve({ size: archive.pointer(), path: outputPath }));
    archive.on('error', reject);

    archive.pipe(output);
    for (const f of files) {
      archive.append(storage.getFileStream(f.storagePath), { name: f.originalName });
    }
    archive.finalize();
  });
};
