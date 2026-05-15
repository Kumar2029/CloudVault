/**
 * Abstract Storage Service Interface
 * All storage providers must implement these methods.
 */
class StorageService {
  async upload(file, options = {}) {
    throw new Error('upload() not implemented');
  }

  async delete(filePath) {
    throw new Error('delete() not implemented');
  }

  async move(oldPath, newPath) {
    throw new Error('move() not implemented');
  }

  getFileStream(filePath) {
    throw new Error('getFileStream() not implemented');
  }

  async exists(filePath) {
    throw new Error('exists() not implemented');
  }

  generatePublicUrl(filePath) {
    throw new Error('generatePublicUrl() not implemented');
  }
}

module.exports = StorageService;
