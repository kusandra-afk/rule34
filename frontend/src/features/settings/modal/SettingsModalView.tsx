import React from 'react';
import { SearchSettingsTab } from './tabs/SearchSettingsTab';
import { PlayerSettingsTab } from './tabs/PlayerSettingsTab';
import { AppearanceSettingsTab } from './tabs/AppearanceSettingsTab';
import { CssEditorTab } from './tabs/CssEditorTab';
import { SystemSettingsTab } from './tabs/SystemSettingsTab';

export const SettingsModalView = React.memo(function SettingsModalView() {
  return (
    <div
      id="settings-modal"
      className="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settingsModalTitle"
    >
      <div className="settings-modal-card">
        <div className="settings-modal-header">
          <div className="settings-title-group">
            <h2 id="settingsModalTitle">Настройки</h2>
            <button
              id="openTutorialBtn"
              type="button"
              className="tutorial-badge-btn"
              title="Открыть инструктаж по поиску и управлению"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <span>Инструктаж</span>
            </button>
          </div>
          <div className="settings-header-actions">
            <button
              id="settings-close-btn"
              type="button"
              className="settings-close-btn"
              aria-label="Закрыть настройки"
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
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Компактная строка поиска по настройкам */}
        <div className="settings-search-bar">
          <div className="settings-search-input-wrap">
            <svg
              className="settings-search-icon"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              id="settingsSearchInput"
              type="search"
              className="settings-search-input"
              placeholder="Поиск по настройкам..."
              autoComplete="off"
              aria-label="Поиск по настройкам"
            />
            <button
              id="settingsSearchClearBtn"
              type="button"
              className="settings-search-clear"
              title="Очистить поиск"
              aria-label="Очистить поиск"
              hidden
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="settings-shell">
          {/* Категории: боковое меню на ПК / горизонтальные табы на телефоне */}
          <nav className="settings-tabs" role="tablist" aria-label="Разделы настроек">
            <button
              id="settings-tab-search"
              type="button"
              role="tab"
              aria-selected="true"
              aria-controls="settings-pane-search"
              tabIndex={0}
              data-pane="settings-pane-search"
              className="settings-tab-btn active"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span>Поиск и лента</span>
            </button>
            <button
              id="settings-tab-player"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-player"
              tabIndex={-1}
              data-pane="settings-pane-player"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Плеер и экран</span>
            </button>
            <button
              id="settings-tab-appearance"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-appearance"
              tabIndex={-1}
              data-pane="settings-pane-appearance"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.48-9-10-9z" />
                <circle cx="6.5" cy="11.5" r="1.5" />
                <circle cx="9.5" cy="7.5" r="1.5" />
                <circle cx="14.5" cy="7.5" r="1.5" />
                <circle cx="17.5" cy="11.5" r="1.5" />
              </svg>
              <span>Оформление</span>
            </button>
            <button
              id="settings-tab-css"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-css"
              tabIndex={-1}
              data-pane="settings-pane-css"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
              <span>CSS-редактор</span>
            </button>
            <button
              id="settings-tab-system"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-system"
              tabIndex={-1}
              data-pane="settings-pane-system"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
              <span>Система и отладка</span>
            </button>
          </nav>

          <div className="settings-modal-body" id="settingsModalBody">
            <div id="settingsSearchEmpty" className="settings-search-empty" hidden>
              Ничего не найдено
            </div>

            <SearchSettingsTab />
            <PlayerSettingsTab />
            <AppearanceSettingsTab />
            <CssEditorTab />
            <SystemSettingsTab />
          </div>
          {/* /settings-modal-body */}
        </div>
        {/* /settings-shell */}
      </div>
      {/* /settings-modal-card */}
    </div>
  );
});
