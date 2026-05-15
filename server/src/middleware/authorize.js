const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Middleware factory: checks user has required permission in workspace.
 * Usage: authorize('upload_file')
 */
function authorize(permission) {
  return async (req, res, next) => {
    const workspaceId = req.params.workspaceId || req.body.workspaceId || req.query.workspaceId;
    if (!workspaceId) return next(); // No workspace context — skip RBAC (personal files)

    const member = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: req.userId } },
      include: { role: true }
    });

    if (!member) return res.status(403).json({ error: 'Not a workspace member' });

    if (permission && !member.role.permissions.includes(permission)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    req.workspaceMember = member;
    req.workspaceId = workspaceId;
    next();
  };
}

/**
 * Middleware: validates workspace access (any role).
 */
function workspaceAccess(req, res, next) {
  return authorize(null)(req, res, next);
}

module.exports = { authorize, workspaceAccess };
