const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const auth = require('../middleware/auth');
const prisma = new PrismaClient();

// Helper: find folder owned by user
async function findUserFolder(id, userId) {
  return prisma.folder.findFirst({ where: { id, userId } });
}

// Create folder
router.post('/', auth, async (req, res, next) => {
  try {
    const { name, parentId } = req.body;
    if (!name) return res.status(400).json({ error: 'Folder name required' });

    const folder = await prisma.folder.create({ data: { name, parentId: parentId || null, userId: req.userId } });
    res.status(201).json(folder);
  } catch (err) { next(err); }
});

// List folders
router.get('/', auth, async (req, res, next) => {
  try {
    const { parentId } = req.query;
    const where = { userId: req.userId, parentId: parentId || null };
    const folders = await prisma.folder.findMany({ where, orderBy: { name: 'asc' } });
    res.json(folders);
  } catch (err) { next(err); }
});

// Rename folder
router.patch('/:id/rename', auth, async (req, res, next) => {
  try {
    const { name } = req.body;
    const folder = await findUserFolder(req.params.id, req.userId);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });

    const updated = await prisma.folder.update({ where: { id: folder.id }, data: { name } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Move folder
router.patch('/:id/move', auth, async (req, res, next) => {
  try {
    const { parentId } = req.body;
    if (parentId === req.params.id) return res.status(400).json({ error: 'Cannot move folder into itself' });

    const folder = await findUserFolder(req.params.id, req.userId);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });

    const updated = await prisma.folder.update({ where: { id: folder.id }, data: { parentId: parentId || null } });
    res.json(updated);
  } catch (err) { next(err); }
});

// Delete folder (cascades to subfolders and files)
router.delete('/:id', auth, async (req, res, next) => {
  try {
    const folder = await findUserFolder(req.params.id, req.userId);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });

    await prisma.folder.delete({ where: { id: folder.id } });
    res.json({ message: 'Deleted' });
  } catch (err) { next(err); }
});

// Get breadcrumb path
router.get('/:id/path', auth, async (req, res, next) => {
  try {
    const breadcrumbs = [];
    let current = await prisma.folder.findFirst({ where: { id: req.params.id, userId: req.userId } });
    while (current) {
      breadcrumbs.unshift({ id: current.id, name: current.name });
      current = current.parentId ? await prisma.folder.findFirst({ where: { id: current.parentId } }) : null;
    }
    res.json(breadcrumbs);
  } catch (err) { next(err); }
});

module.exports = router;
