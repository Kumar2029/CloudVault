/**
 * Storage Provider Interface
 * All providers must implement these methods.
 */
class StorageProvider {
  async upload(stream, options = {}) { throw new Error('Not implemented'); }
  async delete(storageKey) { throw new Error('Not implemented'); }
  async move(oldKey, newKey) { throw new Error('Not implemented'); }
  async copy(sourceKey, targetKey) { throw new Error('Not implemented'); }
  async exists(storageKey) { throw new Error('Not implemented'); }
  getStream(storageKey, options = {}) { throw new Error('Not implemented'); }
  generateAccessUrl(storageKey) { throw new Error('Not implemented'); }
  async generateSignedUrl(storageKey, expiresIn = 3600) { throw new Error('Not implemented'); }
}

module.exports = StorageProvider;
