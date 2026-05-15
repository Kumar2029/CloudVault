const path = require('path');

function sanitizePath(p) {
  const normalized = path.posix.normalize(p).replace(/^(\.\.(\/|$))+/, '');
  if (normalized.includes('..')) throw new Error('Path traversal detected');
  return normalized;
}

function sanitizeFilename(name) {
  return name.replace(/[^\w\s.\-()]/g, '_').replace(/\.{2,}/g, '.').replace(/^\./, '_').slice(0, 255);
}

module.exports = { sanitizePath, sanitizeFilename };
