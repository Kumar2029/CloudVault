module.exports = {
  default: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
  media: { attempts: 2, backoff: { type: 'fixed', delay: 5000 } },
  cleanup: { attempts: 5, backoff: { type: 'exponential', delay: 10000 } },
  critical: { attempts: 10, backoff: { type: 'exponential', delay: 1000 } },
};
