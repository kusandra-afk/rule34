import { SETTINGS_PREVIEW_TEMPLATE_HTML } from './previewTemplate';

export function AppearancePreview() {
  return (
    <div className="advanced-preview-col" id="appearancePreviewCol">
                  <div className="mobile-preview-sticky-bar">
                    <button
                      type="button"
                      id="mobilePreviewToggleBtn"
                      className="mobile-preview-toggle-btn"
                      aria-expanded="false"
                      aria-controls="settingsPreviewWrapper"
                    >
                      <span className="preview-toolbar-dot" />
                      <span className="mobile-preview-title">Предпросмотр</span>
                      <span className="mobile-preview-toggle-state" id="mobilePreviewToggleState">
                        Показать превью
                      </span>
                      <svg
                        className="mobile-preview-chevron"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      id="mobilePreviewFullscreenBtn"
                      className="mobile-preview-fullscreen-btn"
                      title="Во весь экран"
                      aria-label="Во весь экран"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                        <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                        <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                        <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                      </svg>
                    </button>
                  </div>

                  <div className="settings-option preview-wrapper" id="settingsPreviewWrapper">
                    <div className="preview-toolbar">
                      <label className="settings-label preview-toolbar-label">
                        <span className="preview-toolbar-dot" />
                        Живой предпросмотр (Мини-сайт)
                      </label>
                      <div className="preview-toolbar-actions">
                        <button
                          id="settingsDemoScrollBtn"
                          type="button"
                          className="r34-btn-secondary preview-scroll-btn"
                        >
                          <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                            <polygon points="5 3 19 12 5 21" />
                          </svg>
                          <span>Авто-скролл</span>
                        </button>
                        <button
                          id="settingsPreviewExpandBtn"
                          type="button"
                          className="r34-btn-secondary preview-scroll-btn"
                          title="Развернуть предпросмотр на весь экран"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            width="10"
                            height="10"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                          </svg>
                          <span>Во весь экран</span>
                        </button>
                      </div>
                    </div>
                    <button
                      id="settingsPreviewCloseBtn"
                      type="button"
                      className="preview-fullscreen-close"
                      title="Свернуть предпросмотр"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>

                    <div className="mock-browser-frame">
                      <div className="mock-browser-bar">
                        <div className="mock-window-dots">
                          <span className="mock-dot mock-dot--red" />
                          <span className="mock-dot mock-dot--yellow" />
                          <span className="mock-dot mock-dot--green" />
                        </div>
                        <div className="mock-address-bar">
                          <svg
                            className="mock-lock-icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                          >
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </svg>
                          <span>rule34-gallery.app/results</span>
                        </div>
                        <span className="mock-tab-badge">PREVIEW</span>
                      </div>

                      <div id="settingsPreviewArea" className="settings-preview-area">
                        <template
                          id="settingsPreviewTemplate"
                          dangerouslySetInnerHTML={{ __html: SETTINGS_PREVIEW_TEMPLATE_HTML }}
                        />
                      </div>
                    </div>

                    <div className="preview-note">
                      <svg
                        className="preview-note-icon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 3l1.9 5.7 5.7 1.9-5.7 1.9L12 18.2l-1.9-5.7L4.4 10.6l5.7-1.9L12 3z" />
                        <path d="M19 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
                      </svg>
                      <span>
                        <b>Интерактивность:</b> Этот мини-сайт полностью реагирует на скругление,
                        зазоры, ширину колонок, прозрачность и размытие карточек, шрифт и громкость
                        в режиме реального времени! Hover-эффекты также поддерживаются!
                      </span>
                    </div>
                  </div>
                </div>
  );
}
