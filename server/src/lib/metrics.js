const client = require('prom-client');

// Default metrics (CPU, memory, event loop)
client.collectDefaultMetrics({ prefix: 'cloudvault_' });

// Custom metrics
const httpRequestDuration = new client.Histogram({
  name: 'cloudvault_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
});

const uploadCounter = new client.Counter({
  name: 'cloudvault_uploads_total',
  help: 'Total file uploads',
  labelNames: ['status'],
});

const activeConnections = new client.Gauge({
  name: 'cloudvault_active_websocket_connections',
  help: 'Active WebSocket connections',
});

const queueSize = new client.Gauge({
  name: 'cloudvault_queue_size',
  help: 'Job queue size',
  labelNames: ['queue'],
});

const storageUsed = new client.Gauge({
  name: 'cloudvault_storage_bytes_used',
  help: 'Total storage bytes used',
});

// Middleware to track request duration
function metricsMiddleware(req, res, next) {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    const route = req.route?.path || req.path;
    end({ method: req.method, route, status: res.statusCode });
  });
  next();
}

// Metrics endpoint handler
async function metricsHandler(req, res) {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
}

module.exports = { metricsMiddleware, metricsHandler, uploadCounter, activeConnections, queueSize, storageUsed };
