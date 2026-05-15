const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const StorageProvider = require('../interfaces/StorageProvider');
const { sanitizePath } = require('../utils/sanitizePath');

const BASE_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', '..', 'uploads');

class LocalStorageProvider extends StorageProvider {
  constructor() {
    super();
    fs.mkdirSync(BASE_DIR, { recursive: true });
  }

  _resolve(key) {
    const safe = sanitizePath(key);
    const resolved = path.resolve(BASE_DIR, safe);
    if (!resolved.startsWith(path.resolve(BASE_DIR))) throw new Error('Path traversal');
    return resolved;
  }

  async upload(stream, options = {}) {
    const { storageKey } = options;
    const fullPath = this._resolve(storageKey);
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });

    return new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(fullPath);
      stream.on('error', reject);
      stream.pipe(ws);
      ws.on('finish', () => resolve({ storageKey, size: ws.bytesWritten }));
      ws.on('error', reject);
    });
  }

  async delete(storageKey) {
    try { await fsp.unlink(this._resolve(storageKey)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }

  async move(oldKey, newKey) {
    const src = this._resolve(oldKey);
    const dest = this._resolve(newKey);
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.rename(src, dest).catch(async () => {
      await fsp.copyFile(src, dest);
      await fsp.unlink(src);
    });
    return newKey;
  }

  async copy(sourceKey, targetKey) {
    const src = this._resolve(sourceKey);
    const dest = this._resolve(targetKey);
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.copyFile(src, dest);
    return targetKey;
  }

  async exists(storageKey) {
    try { await fsp.access(this._resolve(storageKey)); return true; } catch { return false; }
  }

  getStream(storageKey, options = {}) {
    return fs.createReadStream(this._resolve(storageKey), options);
  }

  generateAccessUrl(storageKey) {
    return `/api/files/stream/${encodeURIComponent(storageKey)}`;
  }

  async generateSignedUrl(storageKey, expiresIn = 3600) {
    // Local provider doesn't support true signed URLs; return access URL
    return this.generateAccessUrl(storageKey);
  }
}

module.exports = LocalStorageProvider;
