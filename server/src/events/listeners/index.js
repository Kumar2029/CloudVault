const eventBus = require('../emitters/eventBus');

// Register listeners that react to events synchronously (lightweight only)
eventBus.on('file.uploaded', (payload) => {
  // Lightweight: log, update counters — heavy work goes to queue
});

eventBus.on('file.deleted', (payload) => {
  // Lightweight cleanup triggers
});

eventBus.on('file.shared', (payload) => {
  // Could notify via socket
});

eventBus.on('upload.completed', (payload) => {
  // Trigger preview generation, metadata extraction
});

module.exports = function registerListeners(io) {
  eventBus.on('file.uploaded', (payload) => {
    if (payload.userId) io.to(`user:${payload.userId}`).emit('file:uploaded', payload);
    if (payload.workspaceId) io.to(`workspace:${payload.workspaceId}`).emit('file:uploaded', payload);
  });

  eventBus.on('file.shared', (payload) => {
    if (payload.userId) io.to(`user:${payload.userId}`).emit('file:shared', payload);
  });

  eventBus.on('file.deleted', (payload) => {
    if (payload.workspaceId) io.to(`workspace:${payload.workspaceId}`).emit('file:deleted', payload);
  });

  eventBus.on('upload.completed', (payload) => {
    if (payload.userId) io.to(`user:${payload.userId}`).emit('upload:complete', payload);
  });
};
