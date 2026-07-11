/**
 * WaveXtract — Download Queue UI Manager
 * Handles queue rendering, real-time updates, and user actions.
 */

import * as api from './api.js';
import { renderQueueItem, showToast } from './components.js';

let _queueContainer = null;
let _tasks = [];

/**
 * Initialize the queue manager.
 */
export function initQueue(containerId) {
  _queueContainer = document.getElementById(containerId);

  // Subscribe to SSE progress updates
  api.onProgress(handleProgressUpdate);
}

/**
 * Load and render the current queue from the server.
 */
export async function refreshQueue() {
  try {
    const data = await api.getQueue();
    _tasks = data.tasks || [];
    renderQueue();
  } catch (err) {
    console.error('Failed to refresh queue:', err);
  }
}

/**
 * Handle a real-time progress update from SSE.
 */
function handleProgressUpdate(taskData) {
  // Update the task in our local array
  const idx = _tasks.findIndex((t) => t.id === taskData.id);
  if (idx >= 0) {
    _tasks[idx] = { ..._tasks[idx], ...taskData };
  } else {
    _tasks.push(taskData);
  }

  // Update just that item's DOM if it exists, else re-render all
  const existingEl = document.getElementById(`queue-item-${taskData.id}`);
  if (existingEl && _queueContainer) {
    const temp = document.createElement('div');
    temp.innerHTML = renderQueueItem(taskData);
    const newEl = temp.firstElementChild;
    existingEl.replaceWith(newEl);
    attachQueueItemListeners(newEl);
  } else {
    renderQueue();
  }

  // Update queue badge count
  updateQueueBadge();
}

/**
 * Render the full queue UI.
 */
function renderQueue() {
  if (!_queueContainer) return;

  if (_tasks.length === 0) {
    _queueContainer.innerHTML = `
      <div class="queue-empty">
        <span class="material-symbols-rounded queue-empty__icon">inbox</span>
        <div class="queue-empty__text">No downloads yet.<br>Paste a YouTube URL to get started.</div>
      </div>
    `;
    return;
  }

  // Sort: active first, then queued, then completed/failed
  const statusOrder = {
    downloading: 0, processing: 0, fetching: 0,
    queued: 1,
    completed: 2, failed: 3, cancelled: 4,
  };
  const sorted = [..._tasks].sort(
    (a, b) => (statusOrder[a.status] ?? 5) - (statusOrder[b.status] ?? 5)
  );

  _queueContainer.innerHTML = sorted.map(renderQueueItem).join('');

  // Attach listeners
  _queueContainer.querySelectorAll('.queue-item').forEach(attachQueueItemListeners);
}

/**
 * Attach cancel/remove listeners to a queue item element.
 */
function attachQueueItemListeners(el) {
  el.querySelectorAll('.queue-cancel-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const taskId = btn.dataset.taskId;
      try {
        await api.cancelTask(taskId);
        showToast('Download cancelled', 'info');
        await refreshQueue();
      } catch (err) {
        showToast(`Cancel failed: ${err.message}`, 'error');
      }
    });
  });

  el.querySelectorAll('.queue-remove-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const taskId = btn.dataset.taskId;
      try {
        await api.cancelTask(taskId);
        // Remove from local array immediately for responsiveness
        _tasks = _tasks.filter((t) => t.id !== taskId);
        renderQueue();
      } catch (err) {
        showToast(`Remove failed: ${err.message}`, 'error');
      }
    });
  });
}

/**
 * Clear all completed/failed tasks.
 */
export async function clearCompletedTasks() {
  try {
    const data = await api.clearCompleted();
    _tasks = _tasks.filter(
      (t) => !['completed', 'failed', 'cancelled'].includes(t.status)
    );
    renderQueue();
    updateQueueBadge();
    if (data.cleared > 0) {
      showToast(`Cleared ${data.cleared} items`, 'success');
    }
  } catch (err) {
    showToast(`Clear failed: ${err.message}`, 'error');
  }
}

/**
 * Update the queue badge on the nav rail.
 */
function updateQueueBadge() {
  const badge = document.getElementById('queue-badge');
  if (!badge) return;

  const activeCount = _tasks.filter(
    (t) => ['queued', 'downloading', 'processing', 'fetching'].includes(t.status)
  ).length;

  if (activeCount > 0) {
    badge.textContent = activeCount;
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

/**
 * Get the current task list.
 */
export function getTasks() {
  return _tasks;
}
