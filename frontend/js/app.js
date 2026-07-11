/**
 * WaveXtract — Main Application Logic
 * Handles SPA navigation, URL submission, format selection, and settings.
 */

import * as api from './api.js';
import * as components from './components.js';
import * as queueModule from './queue.js';

// ─── State ─────────────────────────────────────────────────

const state = {
  currentPage: 'home',
  videoInfo: null,
  formats: null,
  settings: {},
  mode: 'video',
  videoFormat: 'mp4',
  audioFormat: 'mp3',
  quality: '1080',
  fps: null,
  audioQuality: '128',
  embedSubs: false,
  subLang: 'en',
  isFetching: false,
  isDownloading: false,
};


// ─── Initialization ────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  // Load theme from localStorage
  const savedTheme = localStorage.getItem('wavextract-theme') || 'forest';
  applyTheme(savedTheme);

  // Connect SSE
  api.connectProgressStream();

  // Initialize queue
  queueModule.initQueue('queue-list');

  // Load formats
  try {
    state.formats = await api.getFormats();
  } catch (e) {
    console.warn('Could not load formats:', e);
  }

  // Load settings
  try {
    state.settings = await api.getSettings();
    state.mode = state.settings.default_mode || 'video';
    state.videoFormat = state.settings.default_video_format || 'mp4';
    state.audioFormat = state.settings.default_audio_format || 'mp3';
    state.quality = state.settings.default_video_quality || '1080';
    state.audioQuality = state.settings.default_audio_quality || '128';
    state.embedSubs = state.settings.embed_subtitles || false;
    state.subLang = state.settings.subtitle_lang || 'en';
  } catch (e) {
    console.warn('Could not load settings:', e);
  }

  // Health check
  try {
    const health = await api.checkHealth();
    const depWarning = document.getElementById('dep-warning');
    if (depWarning && health.dependencies) {
      depWarning.innerHTML = components.renderDepWarning(health.dependencies);
    }
  } catch (e) {
    console.warn('Health check failed:', e);
  }

  // Setup navigation
  setupNavigation();

  // Setup URL input
  setupUrlInput();

  // Setup ripple effects
  document.querySelectorAll('.btn, .btn-filled, .btn-tonal, .btn-outlined, .fab, .nav-rail__item').forEach(
    components.addRipple
  );

  // Open folder handler
  window.__openFolder = async () => {
    try {
      await api.openDownloadFolder();
    } catch (e) {
      components.showToast('Could not open folder', 'error');
    }
  };

  // Navigate to home
  navigateTo('home');
});


// ─── Navigation ────────────────────────────────────────────

function setupNavigation() {
  document.querySelectorAll('.nav-rail__item').forEach((item) => {
    item.addEventListener('click', () => {
      const page = item.dataset.page;
      if (page) navigateTo(page);
    });
  });
}

function navigateTo(page) {
  state.currentPage = page;

  // Update nav rail active state
  document.querySelectorAll('.nav-rail__item').forEach((item) => {
    item.classList.toggle('nav-rail__item--active', item.dataset.page === page);
  });

  // Show/hide pages
  document.querySelectorAll('.page').forEach((p) => {
    if (p.dataset.page === page) {
      p.style.display = 'block';
      p.classList.add('page-transition-enter');
      // Remove animation class after it plays
      setTimeout(() => p.classList.remove('page-transition-enter'), 350);
    } else {
      p.style.display = 'none';
    }
  });

  // Page-specific init
  if (page === 'queue') {
    queueModule.refreshQueue();
  } else if (page === 'settings') {
    renderSettingsPage();
  }
}


// ─── URL Input ─────────────────────────────────────────────

function setupUrlInput() {
  const input = document.getElementById('url-input');
  const fetchBtn = document.getElementById('fetch-btn');

  if (!input || !fetchBtn) return;

  fetchBtn.addEventListener('click', () => handleFetch());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleFetch();
  });

  // Auto-paste detection
  input.addEventListener('paste', () => {
    setTimeout(() => handleFetch(), 100);
  });
}

async function handleFetch() {
  const input = document.getElementById('url-input');
  const url = input?.value?.trim();
  if (!url) {
    components.showToast('Please paste a YouTube URL', 'info');
    return;
  }

  if (state.isFetching) return;
  state.isFetching = true;

  const resultsContainer = document.getElementById('results-container');
  const fetchBtn = document.getElementById('fetch-btn');

  // Show skeleton
  resultsContainer.innerHTML = components.renderInfoSkeleton();
  fetchBtn.disabled = true;
  fetchBtn.innerHTML = '<span class="spinner" style="width:20px;height:20px;border-width:2px"></span> Fetching...';

  try {
    const info = await api.fetchVideoInfo(url);
    state.videoInfo = info;

    // Render video info card + options
    let html = components.renderVideoInfoCard(info);
    html += components.renderDownloadOptions(info, state.formats, {
      mode: state.mode,
      videoFormat: state.videoFormat,
      audioFormat: state.audioFormat,
      quality: state.quality,
      audioQuality: state.audioQuality,
      embedSubs: state.embedSubs,
    });

    resultsContainer.innerHTML = html;

    // Attach event listeners to the new controls
    attachDownloadOptionsListeners();

    components.showToast(
      info.type === 'playlist'
        ? `Playlist found: ${info.entry_count} videos`
        : 'Video info loaded',
      'success'
    );
  } catch (err) {
    resultsContainer.innerHTML = '';
    components.showToast(err.message || 'Failed to fetch video info', 'error');
  } finally {
    state.isFetching = false;
    fetchBtn.disabled = false;
    fetchBtn.innerHTML = '<span class="material-symbols-rounded">search</span> Fetch';
  }
}


// ─── Download Options Listeners ────────────────────────────

function attachDownloadOptionsListeners() {
  // Mode toggle
  const modeToggle = document.getElementById('mode-toggle');
  if (modeToggle) {
    modeToggle.querySelectorAll('.mode-toggle__btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        modeToggle.querySelectorAll('.mode-toggle__btn').forEach((b) =>
          b.classList.toggle('mode-toggle__btn--active', b.dataset.mode === state.mode)
        );
        document.getElementById('video-options').style.display = state.mode === 'video' ? 'block' : 'none';
        document.getElementById('audio-options').style.display = state.mode === 'audio' ? 'block' : 'none';

        // Update download button label
        updateDownloadButtonLabel();
      });
    });
  }

  // Format chips (video)
  document.querySelectorAll('#video-format-chips .format-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.videoFormat = chip.dataset.format;
      document.querySelectorAll('#video-format-chips .format-chip').forEach((c) =>
        c.classList.toggle('chip--selected', c.dataset.format === state.videoFormat)
      );
    });
  });

  // Format chips (audio)
  document.querySelectorAll('#audio-format-chips .format-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.audioFormat = chip.dataset.format;
      document.querySelectorAll('#audio-format-chips .format-chip').forEach((c) =>
        c.classList.toggle('chip--selected', c.dataset.format === state.audioFormat)
      );
    });
  });

  // Quality select
  const qualitySelect = document.getElementById('video-quality');
  if (qualitySelect) {
    qualitySelect.addEventListener('change', () => {
      state.quality = qualitySelect.value;
    });
  }

  // FPS select
  const fpsSelect = document.getElementById('video-fps');
  if (fpsSelect) {
    fpsSelect.addEventListener('change', () => {
      state.fps = fpsSelect.value ? parseInt(fpsSelect.value) : null;
    });
  }

  // Audio quality select
  const audioQualitySelect = document.getElementById('audio-quality');
  if (audioQualitySelect) {
    audioQualitySelect.addEventListener('change', () => {
      state.audioQuality = audioQualitySelect.value;
    });
  }

  // Subtitle toggle
  const embedSubsToggle = document.getElementById('embed-subs');
  if (embedSubsToggle) {
    embedSubsToggle.addEventListener('change', () => {
      state.embedSubs = embedSubsToggle.checked;
      const subLangSelect = document.getElementById('sub-lang');
      if (subLangSelect) subLangSelect.disabled = !state.embedSubs;
    });
  }

  // Subtitle language
  const subLangSelect = document.getElementById('sub-lang');
  if (subLangSelect) {
    subLangSelect.addEventListener('change', () => {
      state.subLang = subLangSelect.value;
    });
  }

  // Download button
  const downloadBtn = document.getElementById('download-btn');
  if (downloadBtn) {
    components.addRipple(downloadBtn);
    downloadBtn.addEventListener('click', handleDownload);
  }
}

function updateDownloadButtonLabel() {
  const btn = document.getElementById('download-btn');
  if (!btn) return;
  const info = state.videoInfo;
  const isPlaylist = info?.type === 'playlist';
  const icon = state.mode === 'video' ? 'download' : 'music_note';
  const label = isPlaylist
    ? `Add ${info.entry_count} ${state.mode === 'video' ? 'Videos' : 'Tracks'} to Queue`
    : `Download ${state.mode === 'video' ? 'Video' : 'Audio'}`;
  btn.innerHTML = `<span class="material-symbols-rounded">${icon}</span> ${label}`;
}


// ─── Download Handler ──────────────────────────────────────

async function handleDownload() {
  if (!state.videoInfo || state.isDownloading) return;

  const info = state.videoInfo;
  const entries = info.entries || [];

  if (entries.length === 0) {
    components.showToast('No downloadable items found', 'error');
    return;
  }

  state.isDownloading = true;
  const downloadBtn = document.getElementById('download-btn');
  if (downloadBtn) {
    downloadBtn.disabled = true;
    downloadBtn.innerHTML = '<span class="spinner" style="width:20px;height:20px;border-width:2px"></span> Adding to queue...';
  }

  try {
    let addedCount = 0;
    for (const entry of entries) {
      const params = {
        url: entry.url || entry.id ? `https://www.youtube.com/watch?v=${entry.id}` : '',
        title: entry.title || 'Unknown',
        thumbnail: entry.thumbnail || '',
        mode: state.mode,
        video_format: state.videoFormat,
        audio_format: state.audioFormat,
        quality: state.quality,
        fps: state.fps,
        audio_quality: state.audioQuality,
        embed_subs: state.embedSubs,
        sub_lang: state.subLang,
        auto_subs: true,
      };

      await api.startDownload(params);
      addedCount++;
    }

    components.showToast(
      addedCount === 1
        ? 'Download started!'
        : `${addedCount} items added to queue!`,
      'success'
    );

    // Switch to queue view
    navigateTo('queue');
  } catch (err) {
    components.showToast(`Download failed: ${err.message}`, 'error');
  } finally {
    state.isDownloading = false;
    if (downloadBtn) {
      downloadBtn.disabled = false;
      updateDownloadButtonLabel();
    }
  }
}


// ─── Settings Page ─────────────────────────────────────────

function renderSettingsPage() {
  const container = document.getElementById('settings-content');
  if (!container) return;

  const currentTheme = localStorage.getItem('wavextract-theme') || 'forest';
  const downloadDir = state.settings.download_dir || 'downloads';

  container.innerHTML = `
    <!-- Theme Section -->
    <div class="settings-section animate-fade-in-up">
      <div class="settings-section__title">
        <span class="material-symbols-rounded">palette</span>
        Theme
      </div>
      <div class="theme-picker" id="theme-picker">
        ${renderThemeSwatch('forest', '🌿 Forest', ['#9CB080', '#618764', '#2B5748', '#273338'], currentTheme)}
        ${renderThemeSwatch('obsidian', '🖤 Obsidian', ['#E1DCC9', '#412D15', '#1F150C', '#000000'], currentTheme)}
        ${renderThemeSwatch('slate', '🌫️ Slate', ['#DFD0B8', '#948979', '#393E46', '#222831'], currentTheme)}
        ${renderThemeSwatch('crimson', '🔥 Crimson', ['#E17564', '#BE3144', '#872341', '#09122C'], currentTheme)}
      </div>
    </div>

    <!-- Downloads Section -->
    <div class="settings-section animate-fade-in-up" style="animation-delay: 50ms">
      <div class="settings-section__title">
        <span class="material-symbols-rounded">folder</span>
        Downloads
      </div>
      <div class="settings-row" style="flex-direction: column; align-items: stretch; gap: 12px">
        <div class="settings-row__label">
          <span class="settings-row__label-title">Download Directory</span>
          <span class="settings-row__label-subtitle">Choose where downloaded files are saved</span>
        </div>
        <div style="display: flex; gap: 8px; align-items: center">
          <input type="text" class="text-field__input" id="download-dir-input"
                 value="${components.escapeHtml(downloadDir)}"
                 placeholder="Enter download folder path..." 
                 style="flex: 1; font-size: 0.875rem; padding: 12px 14px" />
          <button class="btn btn-tonal" id="browse-folder-btn" style="flex-shrink: 0">
            <span class="material-symbols-rounded icon-sm">folder</span>
            Browse
          </button>
        </div>
        <div style="display: flex; gap: 8px; justify-content: flex-end">
          <button class="btn btn-outlined" id="open-folder-btn">
            <span class="material-symbols-rounded icon-sm">folder_open</span>
            Open Folder
          </button>
          <button class="btn btn-filled" id="save-folder-btn">
            <span class="material-symbols-rounded icon-sm">save</span>
            Save Path
          </button>
        </div>
      </div>
    </div>

    <!-- Defaults Section -->
    <div class="settings-section animate-fade-in-up" style="animation-delay: 100ms">
      <div class="settings-section__title">
        <span class="material-symbols-rounded">tune</span>
        Default Settings
      </div>
      <div class="settings-row">
        <div class="settings-row__label">
          <span class="settings-row__label-title">Default Mode</span>
          <span class="settings-row__label-subtitle">Video or Audio</span>
        </div>
        <div class="select-wrapper">
          <select class="select" id="setting-default-mode">
            <option value="video" ${state.settings.default_mode === 'video' ? 'selected' : ''}>Video</option>
            <option value="audio" ${state.settings.default_mode === 'audio' ? 'selected' : ''}>Audio</option>
          </select>
        </div>
      </div>
      <div class="settings-row">
        <div class="settings-row__label">
          <span class="settings-row__label-title">Default Video Format</span>
        </div>
        <div class="select-wrapper">
          <select class="select" id="setting-video-format">
            ${['mp4', 'mkv', 'mov', 'webm'].map(f => `<option value="${f}" ${state.settings.default_video_format === f ? 'selected' : ''}>${f.toUpperCase()}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="settings-row">
        <div class="settings-row__label">
          <span class="settings-row__label-title">Default Audio Format</span>
        </div>
        <div class="select-wrapper">
          <select class="select" id="setting-audio-format">
            ${['mp3', 'm4a', 'flac', 'wav', 'aac', 'ogg'].map(f => `<option value="${f}" ${state.settings.default_audio_format === f ? 'selected' : ''}>${f.toUpperCase()}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="settings-row">
        <div class="settings-row__label">
          <span class="settings-row__label-title">Embed Subtitles by Default</span>
        </div>
        <label class="switch">
          <input type="checkbox" class="switch__input" id="setting-embed-subs" ${state.settings.embed_subtitles ? 'checked' : ''}>
          <span class="switch__track"><span class="switch__thumb"></span></span>
        </label>
      </div>
    </div>

    <!-- About Section -->
    <div class="settings-section animate-fade-in-up" style="animation-delay: 150ms">
      <div class="settings-section__title">
        <span class="material-symbols-rounded">info</span>
        About
      </div>
      <div class="settings-row">
        <div class="settings-row__label">
          <span class="settings-row__label-title">WaveXtract</span>
          <span class="settings-row__label-subtitle">Version 1.0.0 — YouTube Video & Audio Downloader</span>
        </div>
      </div>
      <div class="settings-row">
        <div class="settings-row__label">
          <span class="settings-row__label-title">Powered by</span>
          <span class="settings-row__label-subtitle">yt-dlp • FFmpeg • FastAPI</span>
        </div>
      </div>
    </div>
  `;

  // Attach settings listeners
  attachSettingsListeners();
}

function renderThemeSwatch(id, label, colors, activeTheme) {
  return `
    <button class="theme-swatch ${id === activeTheme ? 'theme-swatch--active' : ''}" data-theme="${id}">
      <div class="theme-swatch__colors">
        <div style="background:${colors[0]}"></div>
        <div style="background:${colors[1]}"></div>
        <div style="background:${colors[2]}"></div>
        <div style="background:${colors[3]}"></div>
      </div>
      <span class="theme-swatch__label">${label}</span>
    </button>
  `;
}

function attachSettingsListeners() {
  // Theme picker
  document.querySelectorAll('.theme-swatch').forEach((swatch) => {
    swatch.addEventListener('click', () => {
      const theme = swatch.dataset.theme;
      applyTheme(theme);
      document.querySelectorAll('.theme-swatch').forEach((s) =>
        s.classList.toggle('theme-swatch--active', s.dataset.theme === theme)
      );
      // Save to backend
      api.updateSettings({ theme_palette: theme }).catch(() => {});
    });
  });

  // Browse folder (native picker)
  const browseFolderBtn = document.getElementById('browse-folder-btn');
  if (browseFolderBtn) {
    browseFolderBtn.addEventListener('click', async () => {
      try {
        browseFolderBtn.disabled = true;
        browseFolderBtn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span>';
        const result = await api.browseFolder();
        if (result.success && result.path) {
          const input = document.getElementById('download-dir-input');
          if (input) input.value = result.path;
          // Auto-save the selected folder
          const updated = await api.updateSettings({ download_dir: result.path });
          state.settings = updated;
          components.showToast('Download folder updated!', 'success');
        }
      } catch (e) {
        components.showToast('Could not open folder picker: ' + e.message, 'error');
      } finally {
        browseFolderBtn.disabled = false;
        browseFolderBtn.innerHTML = '<span class="material-symbols-rounded icon-sm">folder</span> Browse';
      }
    });
  }

  // Save folder path (manual input)
  const saveFolderBtn = document.getElementById('save-folder-btn');
  if (saveFolderBtn) {
    saveFolderBtn.addEventListener('click', async () => {
      const input = document.getElementById('download-dir-input');
      const newPath = input?.value?.trim();
      if (!newPath) {
        components.showToast('Please enter a folder path', 'error');
        return;
      }
      try {
        const updated = await api.updateSettings({ download_dir: newPath });
        state.settings = updated;
        components.showToast('Download folder saved!', 'success');
      } catch (e) {
        components.showToast('Invalid folder path: ' + e.message, 'error');
      }
    });
  }

  // Open folder in Explorer
  const openFolderBtn = document.getElementById('open-folder-btn');
  if (openFolderBtn) {
    openFolderBtn.addEventListener('click', async () => {
      try {
        await api.openDownloadFolder();
      } catch (e) {
        components.showToast('Could not open folder', 'error');
      }
    });
  }

  // Settings selects
  const settingsMap = {
    'setting-default-mode': 'default_mode',
    'setting-video-format': 'default_video_format',
    'setting-audio-format': 'default_audio_format',
  };

  Object.entries(settingsMap).forEach(([elId, settingKey]) => {
    const el = document.getElementById(elId);
    if (el) {
      el.addEventListener('change', async () => {
        try {
          const updated = await api.updateSettings({ [settingKey]: el.value });
          state.settings = updated;
          components.showToast('Setting saved', 'success', 2000);
        } catch (e) {
          components.showToast('Failed to save setting', 'error');
        }
      });
    }
  });

  // Embed subs toggle
  const embedSubsEl = document.getElementById('setting-embed-subs');
  if (embedSubsEl) {
    embedSubsEl.addEventListener('change', async () => {
      try {
        const updated = await api.updateSettings({ embed_subtitles: embedSubsEl.checked });
        state.settings = updated;
        state.embedSubs = embedSubsEl.checked;
        components.showToast('Setting saved', 'success', 2000);
      } catch (e) {
        components.showToast('Failed to save setting', 'error');
      }
    });
  }
}


// ─── Theme Management ──────────────────────────────────────

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('wavextract-theme', theme);
}


// ─── Queue Page (Clear button) ─────────────────────────────

// Export for inline onclick handlers
window.__clearCompleted = () => queueModule.clearCompletedTasks();
window.__openFolder = async () => {
  try { await api.openDownloadFolder(); } catch(e) { components.showToast('Could not open folder', 'error'); }
};
