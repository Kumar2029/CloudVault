const { v4: uuidv4 } = require('uuid');
const path = require('path');

function generateStorageKey({ organizationId, workspaceId, filename }) {
  const ext = path.extname(filename);
  const id = uuidv4();
  return `organizations/${organizationId}/workspaces/${workspaceId}/files/${id}${ext}`;
}

function generateTempKey(uploadId, chunkIndex) {
  return `temp/chunks/${uploadId}/${chunkIndex}`;
}

module.exports = { generateStorageKey, generateTempKey };
