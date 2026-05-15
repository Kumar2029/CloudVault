const path = require('path');
const mimeTypes = require('mime-types');

// Dangerous extensions that should be blocked
const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.scr', '.com', '.vbs', '.wsf', '.hta'
]);

// Validate MIME type matches extension
function validateMime(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  const expectedMime = mimeTypes.lookup(ext);

  // Block dangerous extensions regardless
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, reason: `File type ${ext} is not allowed` };
  }

  // If we can determine expected MIME, check for mismatch
  if (expectedMime && file.mimetype !== expectedMime) {
    // Allow some common mismatches (browsers are inconsistent)
    const allowedMismatches = {
      'text/plain': ['application/octet-stream'],
      'application/octet-stream': ['text/plain'],
    };
    const allowed = allowedMismatches[expectedMime] || [];
    if (!allowed.includes(file.mimetype)) {
      return { valid: false, reason: `MIME mismatch: expected ${expectedMime}, got ${file.mimetype}` };
    }
  }

  return { valid: true };
}

// Sanitize filename
function sanitizeFilename(filename) {
  return filename
    .replace(/[^\w\s.\-()]/g, '_')  // Replace special chars
    .replace(/\.{2,}/g, '.')         // No double dots
    .replace(/^\./, '_')             // No leading dot
    .slice(0, 255);                  // Max length
}

// Validate path has no traversal
function validatePath(p) {
  const normalized = path.normalize(p);
  if (normalized.includes('..') || normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    return false;
  }
  return true;
}

// File validation middleware
function fileValidation(req, res, next) {
  if (!req.files && !req.file) return next();

  const files = req.files || [req.file];
  for (const file of files) {
    const result = validateMime(file);
    if (!result.valid) {
      return res.status(400).json({ error: result.reason });
    }
    file.originalname = sanitizeFilename(file.originalname);
  }
  next();
}

// Upload-specific rate limit config
const uploadRateLimit = require('express-rate-limit')({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 100,
  message: { error: 'Upload limit exceeded. Try again later.' },
  keyGenerator: (req) => req.userId || req.ip,
});

module.exports = { fileValidation, validateMime, sanitizeFilename, validatePath, uploadRateLimit, BLOCKED_EXTENSIONS };
