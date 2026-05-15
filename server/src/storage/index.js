const LocalStorageProvider = require('./providers/LocalStorageProvider');

function createStorageProvider() {
  const provider = process.env.STORAGE_PROVIDER || 'local';
  switch (provider) {
    case 'minio':
      const MinIOStorageProvider = require('./providers/MinIOStorageProvider');
      return new MinIOStorageProvider();
    case 'local':
    default:
      return new LocalStorageProvider();
  }
}

const storage = createStorageProvider();
module.exports = storage;
