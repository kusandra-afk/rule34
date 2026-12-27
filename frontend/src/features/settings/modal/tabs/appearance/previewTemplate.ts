export const SETTINGS_PREVIEW_TEMPLATE_HTML = `
<div class="preview-mini-header">
  <div id="previewLogoContainer" class="preview-logo">
    <span class="preview-logo-accent">Rule34</span>
    <span class="preview-logo-white">Gallery</span>
  </div>
  <div class="preview-mode-tabs">
    <span class="preview-mode-tab preview-mode-tab--active">Галерея</span>
    <span class="preview-mode-tab">Избранное</span>
  </div>
</div>

<div class="preview-search">
  <div class="preview-search-bar">
    <div class="preview-search-tags">
      <span class="preview-chip">anime <span class="preview-chip-x"><svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span></span>
      <span class="preview-chip">solo <span class="preview-chip-x"><svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span></span>
    </div>
    <div class="preview-search-actions">
      <svg class="preview-gear-icon" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="2.5"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
      <span class="preview-search-btn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><circle cx="11" cy="11" r="8"></circle><line x1="17" y1="17" x2="22" y2="22"></line></svg>
      </span>
    </div>
  </div>
  <div class="preview-results-note">Найдено 5,204 публикации • Страница 1 из 104</div>
</div>

<div id="settingsPreviewGrid">

  <div class="preview-card">
    <div class="preview-media preview-media--warm preview-media--h100">
      <svg class="preview-media-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
      <span class="preview-gif-badge">GIF</span>
    </div>
    <div class="preview-info">
      <div class="preview-title">Illustration #5240</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent">girl</span>
        <span class="preview-tag">solo</span>
      </div>
    </div>
  </div>

  <div class="preview-card">
    <div class="preview-media preview-media--cool preview-media--h140">
      <svg class="preview-media-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
    </div>
    <div class="preview-info">
      <div class="preview-title">High Quality Render</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent preview-tag--cyan-bg">cute</span>
        <span class="preview-tag">high_res</span>
      </div>
    </div>
  </div>

  <div class="preview-card">
    <div class="preview-media preview-media--green preview-media--h110">
      <div class="preview-sound-indicator">
        <svg id="previewSoundIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <path id="previewSoundWaves" d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        </svg>
      </div>
      <div class="preview-play-btn">
        <svg viewBox="0 0 72 72"><polygon points="24,18 52,36 24,54" fill="#fff"></polygon></svg>
      </div>
      <div class="preview-player-bar">
        <div class="preview-player-progress">
          <div class="preview-player-fill"></div>
        </div>
        <div class="preview-volume-group">
          <svg class="preview-volume-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
          <div class="preview-volume-track">
            <div id="previewVolumeBar"></div>
          </div>
        </div>
      </div>
    </div>
    <div class="preview-info">
      <div class="preview-title">Active Video Player</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent preview-tag--green-bg">video</span>
        <span class="preview-tag">smooth</span>
      </div>
    </div>
  </div>

  <div class="preview-card">
    <div class="preview-media preview-media--gold preview-media--h90">
      <svg class="preview-media-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
    </div>
    <div class="preview-info">
      <div class="preview-title">Landscape Preview</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent">scenery</span>
      </div>
    </div>
  </div>

</div>
`;
