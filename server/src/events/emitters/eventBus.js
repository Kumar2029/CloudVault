const { EventEmitter } = require('events');
const { Queue } = require('bullmq');

const connection = { host: process.env.REDIS_HOST || 'localhost', port: parseInt(process.env.REDIS_PORT || '6379') };

class EventBus extends EventEmitter {
  constructor() {
    super();
    this.queues = {};
  }

  getQueue(name) {
    if (!this.queues[name]) {
      this.queues[name] = new Queue(name, { connection });
    }
    return this.queues[name];
  }

  async dispatch(event, payload) {
    this.emit(event, payload);
    // Route to appropriate queue based on event type
    const routing = {
      'file.uploaded': 'file-processing',
      'file.deleted': 'file-cleanup',
      'file.shared': 'notifications',
      'file.restored': 'notifications',
      'upload.completed': 'file-processing',
      'preview.generate': 'media-processing',
      'metadata.extract': 'file-processing',
      'workspace.member_added': 'notifications',
    };
    const queueName = routing[event];
    if (queueName) {
      await this.getQueue(queueName).add(event, { event, payload, timestamp: Date.now() });
    }
  }
}

const eventBus = new EventBus();
module.exports = eventBus;
