import api from '../api';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

export class UploadController {
  constructor(file, { folderId, onProgress, onComplete, onError, onStatusChange }) {
    this.file = file;
    this.folderId = folderId;
    this.onProgress = onProgress;
    this.onComplete = onComplete;
    this.onError = onError;
    this.onStatusChange = onStatusChange;

    this.uploadId = null;
    this.totalChunks = 0;
    this.uploadedChunks = [];
    this.status = 'pending'; // pending, uploading, paused, completed, cancelled, error
    this.currentChunkIndex = 0;
    this._abortController = null;
  }

  _setStatus(status) {
    this.status = status;
    if (this.onStatusChange) this.onStatusChange(status);
  }

  async start() {
    try {
      this._setStatus('uploading');

      // Initiate session
      const { data: session } = await api.post('/uploads/initiate', {
        filename: this.file.name,
        fileSize: this.file.size,
        mimeType: this.file.type || 'application/octet-stream',
        folderId: this.folderId || null
      });

      this.uploadId = session.uploadId;
      this.totalChunks = session.totalChunks;

      // Check for existing chunks (resume)
      try {
        const { data: statusData } = await api.get(`/uploads/${this.uploadId}/status`);
        this.uploadedChunks = statusData.uploadedChunks || [];
      } catch {}

      await this._uploadChunks();
    } catch (err) {
      if (this.status !== 'cancelled') {
        this._setStatus('error');
        if (this.onError) this.onError(err);
      }
    }
  }

  async _uploadChunks() {
    for (let i = 0; i < this.totalChunks; i++) {
      if (this.status === 'paused' || this.status === 'cancelled') return;
      if (this.uploadedChunks.includes(i)) continue;

      this.currentChunkIndex = i;
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, this.file.size);
      const chunk = this.file.slice(start, end);

      const formData = new FormData();
      formData.append('chunk', chunk);
      formData.append('chunkIndex', i.toString());

      this._abortController = new AbortController();

      try {
        await api.post(`/uploads/${this.uploadId}/chunk`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          signal: this._abortController.signal
        });
      } catch (err) {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        throw err;
      }

      this.uploadedChunks.push(i);
      if (this.onProgress) {
        this.onProgress({
          uploaded: this.uploadedChunks.length,
          total: this.totalChunks,
          percent: Math.round((this.uploadedChunks.length / this.totalChunks) * 100)
        });
      }
    }

    if (this.status === 'cancelled') return;

    // Complete
    const { data: result } = await api.post(`/uploads/${this.uploadId}/complete`);
    this._setStatus('completed');
    if (this.onComplete) this.onComplete(result);
  }

  pause() {
    if (this.status !== 'uploading') return;
    this._setStatus('paused');
    if (this._abortController) this._abortController.abort();
  }

  async resume() {
    if (this.status !== 'paused') return;
    this._setStatus('uploading');
    try {
      await this._uploadChunks();
    } catch (err) {
      if (this.status !== 'cancelled') {
        this._setStatus('error');
        if (this.onError) this.onError(err);
      }
    }
  }

  cancel() {
    this._setStatus('cancelled');
    if (this._abortController) this._abortController.abort();
  }
}

export function shouldUseChunkedUpload(file) {
  return file.size > CHUNK_SIZE;
}
