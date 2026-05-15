const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const StorageService = require('./StorageService');

const BASE_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', '..', 'uploads');

class LocalStorageService extends StorageService {
  constructor() {
    super();
    fs.mkdirSync(BASE_DIR, { recursive: true });
  }

  _sanitize(p) {
    const normalized = path.normalize(p).replace(/^(\.\.(\/|\\|$))+/, '');
    if (normalized.includes('..')) throw new Error('Invalid path');
    return normalized;
  }

  _resolve(filePath) {
    const resolved = path.resolve(BASE_DIR, this._sanitize(filePath));
    if (!resolved.startsWith(path.resolve(BASE_DIR))) throw new Error('Path traversal detected');
    return resolved;
  }

  _buildPath(userId, folderId) {
    const parts = [userId];
    if (folderId) parts.push(folderId);
    return path.join(...parts);
  }

  async upload(file, options = {}) {
    const { userId, folderId } = options;
    const dir = this._buildPath(userId, folderId);
    const fullDir = this._resolve(dir);
    await fsp.mkdir(fullDir, { recursive: true });

    const ext = path.extname(file.originalname);
    const filename = `${uuidv4()}${ext}`;
    const storagePath = path.join(dir, filename);
    const fullPath = path.join(fullDir, filename);

    if (file.path) {
      // Multer temp file — move it
      await fsp.rename(file.path, fullPath).catch(async () => {
        // Cross-device: fallback to copy+delete
        await fsp.copyFile(file.path, fullPath);
        await fsp.unlink(file.path);
      });
    } else if (file.buffer) {
      await fsp.writeFile(fullPath, file.buffer);
    }

    return { storagePath, fullPath, filename };
  }

  async uploadFromStream(readStream, storagePath) {
    const fullPath = this._resolve(storagePath);
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });
    return new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(fullPath);
      readStream.pipe(ws);
      ws.on('finish', () => resolve(fullPath));
      ws.on('error', reject);
    });
  }

  async delete(filePath) {
    const fullPath = this._resolve(filePath);
    try { await fsp.unlink(fullPath); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }

  async move(oldPath, newPath) {
    const src = this._resolve(oldPath);
    const dest = this._resolve(newPath);
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.rename(src, dest).catch(async () => {
      await fsp.copyFile(src, dest);
      await fsp.unlink(src);
    });
    return newPath;
  }

  getFileStream(filePath, options = {}) {
    const fullPath = this._resolve(filePath);
    return fs.createReadStream(fullPath, options);
  }

  async exists(filePath) {
    try {
      await fsp.access(this._resolve(filePath));
      return true;
    } catch { return false; }
  }

  generatePublicUrl(filePath) {
    return `/api/files/stream/${encodeURIComponent(filePath)}`;
  }
}

module.exports = LocalStorageService;
