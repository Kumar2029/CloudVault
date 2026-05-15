const metadataProcessor = require('../../jobs/processors/metadata');
const thumbnailProcessor = require('../../jobs/processors/thumbnails');

const handlers = {
  'file.uploaded': async (payload) => {
    await metadataProcessor({ data: { payload } });
    await thumbnailProcessor({ data: { payload } });
    return { fileId: payload.fileId, processed: true };
  },

  'upload.completed': async (payload) => {
    await metadataProcessor({ data: { payload } });
    await thumbnailProcessor({ data: { payload } });
    return { fileId: payload.fileId, processed: true };
  },

  'file.deleted': async (payload) => {
    return { action: 'cleanup_file', storageKey: payload.storageKey };
  },

  'preview.generate': async (payload) => {
    return thumbnailProcessor({ data: { payload } });
  },

  'metadata.extract': async (payload) => {
    return metadataProcessor({ data: { payload } });
  },
};

module.exports = handlers;
