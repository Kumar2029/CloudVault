const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV !== 'production' ? { target: 'pino/file', options: { destination: 1 } } : undefined,
  formatters: {
    level: (label) => ({ level: label }),
  },
  base: { service: 'cloudvault-api' },
});

module.exports = logger;
