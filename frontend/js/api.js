/**
 * WaveXtract — API Client Module
 * Handles all communication with the FastAPI backend.
 */

const API_BASE = '/api';

/**
 * Generic fetch wrapper with error handling.
 */
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const config = {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  };

  try {
    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
      const errorMsg = data.detail || data.message || `HTTP ${response.status}`;
      throw new Error(errorMsg);
    }

    return data;
  } catch (error) {
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('Cannot connect to WaveXtract server. Is it running?');
    }
    throw error;
  }
}

// ─── API Methods ───────────────────────────────────────────

/**
 * Health check — verify server and dependencies.
 */
export async function checkHealth() {
  return apiRequest('/check');
}

/**
 * Fetch video/playlist metadata.
 */
export async function fetchVideoInfo(url) {
  return apiRequest('/info', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

/**
 * Start a download (adds to queue).
 */
export async function startDownload(params) {
  return apiRequest('/download', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

/**
 * Get the current download queue.
 */
export async function getQueue() {
  return apiRequest('/queue');
}

/**
 * Cancel or remove a task from the queue.
 */
export async function cancelTask(taskId) {
  return apiRequest(`/queue/${taskId}`, { method: 'DELETE' });
}

/**
 * Clear all completed/failed/cancelled tasks.
 */
export async function clearCompleted() {
  return apiRequest('/queue', { method: 'DELETE' });
}

/**
 * Get supported formats and quality options.
 */
export async function getFormats() {
  return apiRequest('/formats');
}

/**
 * Get current settings.
 */
export async function getSettings() {
  return apiRequest('/settings');
}

/**
 * Update settings.
 */
export async function updateSettings(updates) {
  return apiRequest('/settings', {
    method: 'POST',
    body: JSON.stringify(updates),
  });
}

/**
 * Open the download folder in Explorer.
 */
export async function openDownloadFolder() {
  return apiRequest('/open-folder', { method: 'POST' });
}

/**
 * Open a native folder picker dialog and return the selected path.
 */
export async function browseFolder() {
  return apiRequest('/browse-folder', { method: 'POST' });
}

// ─── SSE (Server-Sent Events) ──────────────────────────────

let _eventSource = null;
let _progressCallbacks = [];

/**
 * Connect to the SSE progress stream.
 */
export function connectProgressStream() {
  if (_eventSource) {
    _eventSource.close();
  }

  _eventSource = new EventSource(`${API_BASE}/progress`);

  _eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      _progressCallbacks.forEach((cb) => cb(data));
    } catch (e) {
      // Ignore keepalive or malformed messages
    }
  };

  _eventSource.onerror = () => {
    // Auto-reconnect is built into EventSource
    console.warn('SSE connection lost, reconnecting...');
  };
}

/**
 * Register a callback for progress updates.
 * Returns an unsubscribe function.
 */
export function onProgress(callback) {
  _progressCallbacks.push(callback);
  return () => {
    _progressCallbacks = _progressCallbacks.filter((cb) => cb !== callback);
  };
}

/**
 * Disconnect from the SSE stream.
 */
export function disconnectProgressStream() {
  if (_eventSource) {
    _eventSource.close();
    _eventSource = null;
  }
}
