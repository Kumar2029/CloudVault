const { Readable } = require('stream');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const provider = require('../../storage');

/**
 * Compatibility adapter: maps old route method signatures to new StorageProvider interface.
 */
const storage = {
  async upload(file, options = {}) {
    const { userId, folderId } = options;
    const ext = path.extname(file.originalname || '');
    const filename = `${uuidv4()}${ext}`;
    const dir = folderId ? `${userId}/${folderId}` : userId;
    const storageKey = `${dir}/${filename}`;

    let stream;
    if (file.buffer) {
      stream = Readable.from(file.buffer);
    } else if (file.path) {
      stream = require('fs').createReadStream(file.path);
    } else {
      throw new Error('File has no buffer or path');
    }

    await provider.upload(stream, { storageKey, size: file.size });
    return { storagePath: storageKey, fullPath: storageKey, filename };
  },

  async uploadFromStream(stream, storageKey) {
    await provider.upload(stream, { storageKey });
    return storageKey;
  },

  async delete(storageKey) {
    return provider.delete(storageKey);
  },

  async move(oldKey, newKey) {
    return provider.move(oldKey, newKey);
  },

  async exists(storageKey) {
    return provider.exists(storageKey);
  },

  getFileStream(storageKey, options = {}) {
    return provider.getStream(storageKey, options);
  },

  generatePublicUrl(storageKey) {
    return provider.generateAccessUrl(storageKey);
  },

  async generateSignedUrl(storageKey, expiresIn) {
    return provider.generateSignedUrl(storageKey, expiresIn);
  },
};

module.exports = storage;
