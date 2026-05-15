const { Client } = require('minio');
const StorageProvider = require('../interfaces/StorageProvider');

class MinIOStorageProvider extends StorageProvider {
  constructor() {
    super();
    this.client = new Client({
      endPoint: process.env.MINIO_ENDPOINT || 'minio',
      port: parseInt(process.env.MINIO_PORT || '9000'),
      useSSL: process.env.MINIO_USE_SSL === 'true',
      accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
      secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
    });
    this.bucket = process.env.MINIO_BUCKET || 'cloudvault';
    this._ensureBucket();
  }

  async _ensureBucket() {
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) await this.client.makeBucket(this.bucket);
  }

  async upload(stream, options = {}) {
    const { storageKey, size } = options;
    await this.client.putObject(this.bucket, storageKey, stream, size || undefined);
    return { storageKey };
  }

  async delete(storageKey) {
    await this.client.removeObject(this.bucket, storageKey);
  }

  async move(oldKey, newKey) {
    await this.client.copyObject(this.bucket, newKey, `/${this.bucket}/${oldKey}`);
    await this.client.removeObject(this.bucket, oldKey);
    return newKey;
  }

  async copy(sourceKey, targetKey) {
    await this.client.copyObject(this.bucket, targetKey, `/${this.bucket}/${sourceKey}`);
    return targetKey;
  }

  async exists(storageKey) {
    try { await this.client.statObject(this.bucket, storageKey); return true; } catch { return false; }
  }

  // Note: returns a Promise<ReadableStream> — callers must await when using MinIO
  async getStream(storageKey, options = {}) {
    return this.client.getObject(this.bucket, storageKey);
  }

  generateAccessUrl(storageKey) {
    return `/api/files/stream/${encodeURIComponent(storageKey)}`;
  }

  async generateSignedUrl(storageKey, expiresIn = 3600) {
    return this.client.presignedGetObject(this.bucket, storageKey, expiresIn);
  }
}

module.exports = MinIOStorageProvider;
