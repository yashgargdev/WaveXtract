/**
 * WaveXtract — Reusable UI Component Builders
 * Creates Material You components programmatically.
 */

// ─── Toast / Snackbar System ───────────────────────────────

let _toastContainer = null;

function _ensureToastContainer() {
  if (!_toastContainer) {
    _toastContainer = document.createElement('div');
    _toastContainer.className = 'toast-container';
    _toastContainer.id = 'toast-container';
    document.body.appendChild(_toastContainer);
  }
  return _toastContainer;
}

/**
 * Show a toast notification.
 * @param {string} message
 * @param {'info'|'error'|'success'} type
 * @param {number} duration - ms before auto-dismiss
 */
export function showToast(message, type = 'info', duration = 4000) {
  const container = _ensureToastContainer();

  const icons = {
    info: 'info',
    error: 'error',
    success: 'check_circle',
  };

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `
    <span class="toast__icon material-symbols-rounded">${icons[type] || 'info'}</span>
    <span class="toast__message">${escapeHtml(message)}</span>
    <button class="toast__close" aria-label="Dismiss">
      <span class="material-symbols-rounded icon-sm">close</span>
    </button>
  `;

  // Close button
  toast.querySelector('.toast__close').addEventListener('click', () => {
    dismissToast(toast);
  });

  container.appendChild(toast);

  // Auto dismiss
  if (duration > 0) {
    setTimeout(() => dismissToast(toast), duration);
  }

  return toast;
}

function dismissToast(toast) {
  if (!toast || !toast.parentNode) return;
  toast.classList.add('toast--exiting');
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 200);
}


// ─── Ripple Effect ─────────────────────────────────────────

/**
 * Attach ripple effect to an element.
 */
export function addRipple(element) {
  element.addEventListener('pointerdown', (e) => {
    const rect = element.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const size = Math.max(rect.width, rect.height);

    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${x - size / 2}px`;
    ripple.style.top = `${y - size / 2}px`;

    element.style.position = element.style.position || 'relative';
    element.style.overflow = 'hidden';
    element.appendChild(ripple);

    setTimeout(() => {
      if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
    }, 600);
  });
}


// ─── Video Info Card ───────────────────────────────────────

/**
 * Render a video info card.
 */
export function renderVideoInfoCard(info) {
  const isPlaylist = info.type === 'playlist';
  const firstEntry = info.entries?.[0] || {};
  const thumbnail = firstEntry.thumbnail || info.thumbnail || '';
  const title = isPlaylist ? info.title : firstEntry.title;

  let metaHtml = '';
  if (firstEntry.uploader) {
    metaHtml += `
      <span class="video-info-card__meta-item">
        <span class="material-symbols-rounded">person</span>
        ${escapeHtml(firstEntry.uploader || info.uploader || '')}
      </span>
    `;
  }
  if (firstEntry.duration_string) {
    metaHtml += `
      <span class="video-info-card__meta-item">
        <span class="material-symbols-rounded">schedule</span>
        ${escapeHtml(firstEntry.duration_string)}
      </span>
    `;
  }

  let playlistHtml = '';
  if (isPlaylist) {
    playlistHtml = `
      <span class="playlist-badge">
        <span class="material-symbols-rounded icon-sm">playlist_play</span>
        Playlist • ${info.entry_count} videos
      </span>
    `;
  }

  // Available qualities
  let qualityBadges = '';
  if (firstEntry.available_heights && firstEntry.available_heights.length > 0) {
    const topQuality = firstEntry.available_heights[0];
    let qualityLabel = `${topQuality}p`;
    if (topQuality >= 2160) qualityLabel = '4K';
    if (topQuality >= 4320) qualityLabel = '8K';
    qualityBadges = `
      <span class="video-info-card__meta-item">
        <span class="material-symbols-rounded">high_quality</span>
        Up to ${qualityLabel}
      </span>
    `;
  }

  // Multi-audio indicator
  let multiAudioHtml = '';
  if (firstEntry.has_multiple_audio) {
    multiAudioHtml = `
      <span class="video-info-card__meta-item" style="color: var(--md-sys-color-tertiary)">
        <span class="material-symbols-rounded">spatial_audio</span>
        Multiple audio tracks
      </span>
    `;
  }

  return `
    <div class="video-info-card" id="video-info-card">
      <img
        class="video-info-card__thumbnail"
        src="${escapeHtml(thumbnail)}"
        alt="Thumbnail"
        onerror="this.style.display='none'"
      />
      <div class="video-info-card__details">
        <div class="video-info-card__title">${escapeHtml(title)}</div>
        <div class="video-info-card__meta">
          ${metaHtml}
          ${qualityBadges}
          ${multiAudioHtml}
        </div>
        ${playlistHtml}
        ${isPlaylist ? renderPlaylistEntries(info.entries) : ''}
      </div>
    </div>
  `;
}

function renderPlaylistEntries(entries) {
  if (!entries || entries.length <= 1) return '';

  const items = entries.slice(0, 50).map((entry, i) => `
    <div class="playlist-entry">
      <span class="playlist-entry__index">${i + 1}</span>
      <span class="playlist-entry__title">${escapeHtml(entry.title || 'Unknown')}</span>
      <span class="playlist-entry__duration">${escapeHtml(entry.duration_string || '')}</span>
    </div>
  `).join('');

  return `
    <div class="playlist-entries">
      ${items}
      ${entries.length > 50 ? `<div class="playlist-entry"><span class="playlist-entry__index">...</span><span class="playlist-entry__title">and ${entries.length - 50} more</span></div>` : ''}
    </div>
  `;
}


// ─── Download Options Builder ──────────────────────────────

/**
 * Build the download options panel HTML.
 */
export function renderDownloadOptions(videoInfo, formats, currentSettings = {}) {
  const firstEntry = videoInfo?.entries?.[0] || {};
  const availableHeights = firstEntry.available_heights || [];
  const availableFps = firstEntry.available_fps || [];
  const availableSubs = [
    ...(firstEntry.available_subtitles || []),
    ...(firstEntry.available_auto_subtitles || []),
  ];
  const uniqueSubs = [...new Set(availableSubs)];

  const isPlaylist = videoInfo?.type === 'playlist';
  const mode = currentSettings.mode || 'video';

  // Video format chips
  const videoFormatChips = (formats?.video_formats || ['mp4', 'mkv', 'mov', 'webm'])
    .map(fmt => `
      <button class="chip format-chip ${fmt === (currentSettings.videoFormat || 'mp4') ? 'chip--selected' : ''}"
              data-format="${fmt}" data-type="video">
        ${fmt.toUpperCase()}
      </button>
    `).join('');

  // Audio format chips
  const audioFormatChips = (formats?.audio_formats || ['mp3', 'm4a', 'flac', 'wav', 'aac', 'ogg'])
    .map(fmt => `
      <button class="chip format-chip ${fmt === (currentSettings.audioFormat || 'mp3') ? 'chip--selected' : ''}"
              data-format="${fmt}" data-type="audio">
        ${fmt.toUpperCase()}
      </button>
    `).join('');

  // Video quality select
  const videoQualities = (formats?.video_qualities || [])
    .filter(q => q.value === 'best' || availableHeights.length === 0 || availableHeights.includes(parseInt(q.value)))
    .map(q => {
      const isSelected = q.value === (currentSettings.quality || '1080');
      return `<option value="${q.value}" ${isSelected ? 'selected' : ''}>${q.label}</option>`;
    }).join('');

  // Frame rate select
  const fpsOptions = (formats?.frame_rates || [24, 25, 30, 48, 50, 60])
    .filter(fps => availableFps.length === 0 || availableFps.includes(fps))
    .map(fps => {
      const isSelected = fps === 30 || (availableFps.length > 0 && !availableFps.includes(30) && fps === availableFps[0]);
      return `<option value="${fps}" ${isSelected ? 'selected' : ''}>${fps} fps</option>`;
    }).join('');

  // Audio quality select
  const audioQualities = (formats?.audio_qualities || []).map(q => {
    return `<option value="${q.value}" ${q.value === (currentSettings.audioQuality || '128') ? 'selected' : ''}>${q.label}</option>`;
  }).join('');

  // Subtitle language select
  const subOptions = uniqueSubs.map(lang =>
    `<option value="${lang}" ${lang === 'en' ? 'selected' : ''}>${lang}</option>`
  ).join('');

  const btnLabel = isPlaylist
    ? `Add ${videoInfo.entry_count} Videos to Queue`
    : 'Download';

  return `
    <div class="download-options" id="download-options">
      <!-- Mode Toggle -->
      <div class="download-options__section">
        <div class="download-options__label">
          <span class="material-symbols-rounded">tune</span>
          Download Mode
        </div>
        <div class="mode-toggle" id="mode-toggle">
          <button class="mode-toggle__btn ${mode === 'video' ? 'mode-toggle__btn--active' : ''}" data-mode="video">
            <span class="material-symbols-rounded icon-sm">videocam</span>
            Video
          </button>
          <button class="mode-toggle__btn ${mode === 'audio' ? 'mode-toggle__btn--active' : ''}" data-mode="audio">
            <span class="material-symbols-rounded icon-sm">music_note</span>
            Audio
          </button>
        </div>
      </div>

      <!-- Video Options -->
      <div id="video-options" style="display: ${mode === 'video' ? 'block' : 'none'}">
        <div class="download-options__section">
          <div class="download-options__label">
            <span class="material-symbols-rounded">movie</span>
            Video Format
          </div>
          <div class="chip-group" id="video-format-chips">
            ${videoFormatChips}
          </div>
        </div>

        <div class="download-options__section">
          <div class="download-options__label">
            <span class="material-symbols-rounded">settings_overscan</span>
            Quality & Frame Rate
          </div>
          <div class="download-options__row">
            <div class="select-wrapper">
              <select class="select" id="video-quality">
                ${videoQualities}
              </select>
            </div>
            <div class="select-wrapper">
              <select class="select" id="video-fps">
                <option value="">Any FPS</option>
                ${fpsOptions}
              </select>
            </div>
          </div>
        </div>

        ${uniqueSubs.length > 0 ? `
        <div class="download-options__section">
          <div class="download-options__label">
            <span class="material-symbols-rounded">subtitles</span>
            Subtitles
          </div>
          <div class="download-options__row">
            <label class="switch">
              <input type="checkbox" class="switch__input" id="embed-subs" ${currentSettings.embedSubs ? 'checked' : ''}>
              <span class="switch__track"><span class="switch__thumb"></span></span>
              <span class="switch__label">Embed subtitles</span>
            </label>
            <div class="select-wrapper">
              <select class="select" id="sub-lang" ${!currentSettings.embedSubs ? 'disabled' : ''}>
                ${subOptions}
              </select>
            </div>
          </div>
        </div>
        ` : ''}
      </div>

      <!-- Audio Options -->
      <div id="audio-options" style="display: ${mode === 'audio' ? 'block' : 'none'}">
        <div class="download-options__section">
          <div class="download-options__label">
            <span class="material-symbols-rounded">audio_file</span>
            Audio Format
          </div>
          <div class="chip-group" id="audio-format-chips">
            ${audioFormatChips}
          </div>
        </div>

        <div class="download-options__section">
          <div class="download-options__label">
            <span class="material-symbols-rounded">graphic_eq</span>
            Audio Quality
          </div>
          <div class="download-options__row">
            <div class="select-wrapper">
              <select class="select" id="audio-quality">
                ${audioQualities}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Download Button -->
    <div class="download-action-bar" id="download-action-bar">
      <button class="fab fab--large fab--extended" id="download-btn">
        <span class="material-symbols-rounded">download</span>
        ${escapeHtml(btnLabel)}
      </button>
    </div>
  `;
}


// ─── Queue Item Renderer ───────────────────────────────────

/**
 * Render a single queue item.
 */
export function renderQueueItem(task) {
  const statusBadgeClass = `badge--${task.status}`;
  const statusLabels = {
    queued: 'Queued',
    fetching: 'Fetching',
    downloading: 'Downloading',
    processing: 'Processing',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };

  const statusIcons = {
    queued: 'hourglass_empty',
    fetching: 'search',
    downloading: 'downloading',
    processing: 'autorenew',
    completed: 'check_circle',
    failed: 'error',
    cancelled: 'cancel',
  };

  const showProgress = ['downloading', 'processing', 'fetching'].includes(task.status);
  const showCancel = ['queued', 'downloading', 'fetching'].includes(task.status);
  const showRemove = ['completed', 'failed', 'cancelled'].includes(task.status);
  const showOpen = task.status === 'completed';

  const formatLabel = task.mode === 'video'
    ? `${task.video_format?.toUpperCase()} • ${task.quality}p`
    : `${task.audio_format?.toUpperCase()} • ${task.audio_quality}kbps`;

  return `
    <div class="queue-item" data-task-id="${task.id}" id="queue-item-${task.id}">
      ${task.thumbnail ? `<img class="queue-item__thumbnail" src="${escapeHtml(task.thumbnail)}" alt="" onerror="this.style.display='none'" />` : '<div class="queue-item__thumbnail"></div>'}
      <div class="queue-item__info">
        <div class="queue-item__title">${escapeHtml(task.title || task.url)}</div>
        <div class="queue-item__subtitle">
          <span class="badge ${statusBadgeClass}">
            <span class="material-symbols-rounded" style="font-size:12px">${statusIcons[task.status] || 'info'}</span>
            ${statusLabels[task.status] || task.status}
          </span>
          &nbsp; ${escapeHtml(formatLabel)}
          ${task.speed ? ` &nbsp;•&nbsp; ${escapeHtml(task.speed)}` : ''}
          ${task.eta ? ` &nbsp;•&nbsp; ETA ${escapeHtml(task.eta)}` : ''}
        </div>
        ${task.error ? `<div class="queue-item__subtitle" style="color: var(--md-sys-color-error)">${escapeHtml(task.error.substring(0, 120))}</div>` : ''}
        ${showProgress ? `
        <div class="queue-item__progress">
          <div class="progress-bar progress-bar--thick ${task.status === 'processing' ? 'progress-bar--indeterminate' : ''}">
            <div class="progress-bar__fill" style="width: ${task.progress || 0}%"></div>
          </div>
        </div>` : ''}
      </div>
      <div class="queue-item__actions">
        ${showOpen ? `<button class="btn-icon" data-tooltip="Open folder" onclick="window.__openFolder && window.__openFolder()"><span class="material-symbols-rounded">folder_open</span></button>` : ''}
        ${showCancel ? `<button class="btn-icon queue-cancel-btn" data-task-id="${task.id}" data-tooltip="Cancel"><span class="material-symbols-rounded">close</span></button>` : ''}
        ${showRemove ? `<button class="btn-icon queue-remove-btn" data-task-id="${task.id}" data-tooltip="Remove"><span class="material-symbols-rounded">delete</span></button>` : ''}
      </div>
    </div>
  `;
}


// ─── Skeleton Loader ───────────────────────────────────────

export function renderInfoSkeleton() {
  return `
    <div class="info-skeleton">
      <div class="info-skeleton__thumb skeleton skeleton--thumbnail"></div>
      <div class="info-skeleton__details">
        <div class="skeleton skeleton--title"></div>
        <div class="skeleton skeleton--text"></div>
        <div class="skeleton skeleton--text" style="width:50%"></div>
      </div>
    </div>
  `;
}


// ─── Dependency Warning ────────────────────────────────────

export function renderDepWarning(deps) {
  const warnings = [];
  if (!deps.ffmpeg) {
    warnings.push('FFmpeg is not installed. Video merging and format conversion will not work. <a href="https://www.gyan.dev/ffmpeg/builds/" target="_blank">Download FFmpeg →</a>');
  }
  if (warnings.length === 0) return '';

  return warnings.map(w => `
    <div class="dep-warning">
      <span class="dep-warning__icon material-symbols-rounded icon-lg">warning</span>
      <span class="dep-warning__text">${w}</span>
    </div>
  `).join('');
}


// ─── Utility ───────────────────────────────────────────────

/**
 * Escape HTML to prevent XSS.
 */
export function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

/**
 * Format seconds to mm:ss or hh:mm:ss.
 */
export function formatDuration(seconds) {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
