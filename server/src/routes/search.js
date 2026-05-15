const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const prisma = new PrismaClient();

// Advanced search with full-text, fuzzy, and filters
router.get('/', auth, async (req, res, next) => {
  try {
    const { q, mime, minSize, maxSize, dateFrom, dateTo, tags, sort = 'relevance', limit = 50, offset = 0 } = req.query;

    if (!q && !mime && !tags) return res.status(400).json({ error: 'At least one search parameter required' });

    const conditions = [`"userId" = '${req.userId}'`, `"isTrashed" = false`];
    const params = [];
    let orderBy = `"createdAt" DESC`;
    let selectExtra = '';

    // Full-text search with ranking (includes OCR/document content)
    if (q) {
      const sanitized = q.replace(/[^\w\s]/g, '').trim();
      conditions.push(`(
        "searchVector" @@ plainto_tsquery('english', $${params.length + 1})
        OR similarity("originalName", $${params.length + 1}) > 0.2
        OR "id" IN (SELECT "fileId" FROM "FileMetadata" WHERE "searchContent" @@ plainto_tsquery('english', $${params.length + 1}))
      )`);
      params.push(sanitized);
      selectExtra = `, ts_rank("searchVector", plainto_tsquery('english', $${params.length})) as rank, similarity("originalName", $${params.length}) as sim`;
      if (sort === 'relevance') orderBy = `rank DESC, sim DESC`;
    }

    // MIME filter
    if (mime) {
      conditions.push(`"mimeType" LIKE $${params.length + 1}`);
      params.push(`${mime}%`);
    }

    // Size filters
    if (minSize) {
      conditions.push(`"size" >= $${params.length + 1}`);
      params.push(BigInt(minSize));
    }
    if (maxSize) {
      conditions.push(`"size" <= $${params.length + 1}`);
      params.push(BigInt(maxSize));
    }

    // Date filters
    if (dateFrom) {
      conditions.push(`"createdAt" >= $${params.length + 1}`);
      params.push(new Date(dateFrom));
    }
    if (dateTo) {
      conditions.push(`"createdAt" <= $${params.length + 1}`);
      params.push(new Date(dateTo));
    }

    // Tag filter
    if (tags) {
      const tagList = tags.split(',').map(t => t.trim());
      conditions.push(`tags && $${params.length + 1}::text[]`);
      params.push(tagList);
    }

    if (sort === 'name') orderBy = `"originalName" ASC`;
    else if (sort === 'size') orderBy = `"size" DESC`;
    else if (sort === 'date') orderBy = `"createdAt" DESC`;

    const query = `
      SELECT "id", "name", "originalName", "mimeType", "size", "folderId", "isFavorite", "tags", "createdAt", "sha256"${selectExtra}
      FROM "File"
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderBy}
      LIMIT ${parseInt(limit)} OFFSET ${parseInt(offset)}
    `;

    const results = await prisma.$queryRawUnsafe(query, ...params);
    res.json(results);
  } catch (err) { next(err); }
});

module.exports = router;
