/**
 * Server Settings & Excluded Tags Synchronization Module
 */

import { StorageManager } from '../storage.js';
import { API_ENDPOINTS } from '../config/constants.js';

let serverExcludedTags = [];
let serverSettings = null;
let serverTursoConfig = null;
let settingsSaveTimeout = null;
let settingsLoadPromise = null;
let suppressSettingsSync = false;
let originalStorageSetItem = null;
let originalStorageRemoveItem = null;
let settingsChangeSeq = 0;
let settingsLoadDone = false;
let settingsDirtyAtStart = false;

// Флаг «есть правки, которых ещё нет на сервере». По нему загрузка не
// затирает свежие локальные значения старыми серверными, а pagehide
// отправляет несохранённое до перезагрузки страницы.
const SETTINGS_DIRTY_KEY = 'r34_settings_dirty';
const SETTINGS_SAVE_DELAY = 250;
// fetch с keepalive не принимает тело больше ~64 КБ — для больших правок
// отправляем обычный запрос.
const KEEPALIVE_LIMIT = 60000;
// Мёртвые ключи прошлых версий: их никто не читает, но они раздували
// settings.json до 1,7 МБ и замедляли сохранение настроек.
const LEGACY_JUNK_PREFIXES = ['r34_r34_'];
const LEGACY_JUNK_KEYS = ['r34_style_before'];

const SETTINGS_SYNC_EXCLUDE_PREFIXES = [
    'r34_duration_',
    'r34_video_position_',
    'liked_',
    'r34_tagtype_',
    'r34_puzzle_',
    'r34_solved_',
    'r34_tagcnt_',
    'r34_r34_',
    'r34_style_before',
    // Старые переопределения акцента/фона из редактора стилей теперь живут
    // в r34_theme_accent и r34_theme_bg. Если восстанавливать их с сервера,
    // они снова перекроют тему и смена акцента перестанет работать.
    'r34_expert_--accent',
    'r34_expert_--body-bg',
    'r34_expert_--dark',
    'r34_expert_--light'
];

const SETTINGS_SYNC_EXCLUDE_KEYS = new Set([
    'r34_active_tags',
    'r34_turso_url',
    'r34_turso_token',
    'r34_viewed_posts',
    'r34_ignore_excluded_tags',
    'r34_ignore_included_tags',
    SETTINGS_DIRTY_KEY
]);

function rawSetItem(key, value) {
    const setter = originalStorageSetItem || localStorage.setItem;
    setter.call(localStorage, key, value);
}

function rawRemoveItem(key) {
    const remover = originalStorageRemoveItem || localStorage.removeItem;
    remover.call(localStorage, key);
}

function scheduleSettingsSave(delay = SETTINGS_SAVE_DELAY) {
    if (settingsSaveTimeout) clearTimeout(settingsSaveTimeout);
    settingsSaveTimeout = setTimeout(() => {
        settingsSaveTimeout = null;
        saveSettingsToServer(false);
    }, delay);
}

function flushPendingSettings() {
    if (!settingsLoadDone && !settingsDirtyAtStart) return;
    if (localStorage.getItem(SETTINGS_DIRTY_KEY) !== '1') return;
    if (settingsSaveTimeout) {
        clearTimeout(settingsSaveTimeout);
        settingsSaveTimeout = null;
    }
    saveSettingsToServer(true);
}

export const getSavedExcludedTags = () => {
    return Array.isArray(serverExcludedTags) ? serverExcludedTags : [];
};

export const saveSavedExcludedTags = async (tagsList) => {
    const normalizedTags = (Array.isArray(tagsList) ? tagsList : [])
        .map(tag => String(tag || '').trim())
        .filter(Boolean);
    await saveExcludedTagsToServer(normalizedTags);
};

function isSettingsSyncKey(key) {
    return key && key.startsWith('r34_') && !SETTINGS_SYNC_EXCLUDE_KEYS.has(key) && !SETTINGS_SYNC_EXCLUDE_PREFIXES.some(prefix => key.startsWith(prefix));
}

export async function loadExcludedTagsFromServer(onLoaded) {
    try {
        const response = await fetch(API_ENDPOINTS.EXCLUDED_TAGS);
        if (response.ok) {
            const data = await response.json();
            if (data.ok && Array.isArray(data.tags)) {
                serverExcludedTags = data.tags;
                // Also sync to localStorage for GalleryController client-side filtering
                rawSetItem('r34_excluded_tags', JSON.stringify(data.tags));

                if (typeof onLoaded === 'function') {
                    onLoaded(data.tags);
                }
                return data.tags;
            }
        }
    } catch (e) {
        console.error('[ServerSync] Error loading excluded tags from server:', e);
    }
    return [];
}

async function saveExcludedTagsToServer(tagsList, onSaved) {
    // Also sync to localStorage for GalleryController client-side filtering
    rawSetItem('r34_excluded_tags', JSON.stringify(tagsList));

    try {
        const response = await fetch(API_ENDPOINTS.EXCLUDED_TAGS, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: tagsList })
        });
        if (response.ok) {
            const data = await response.json();
            if (data.ok) {
                console.log('[ServerSync] Excluded tags saved successfully:', data.tags);
                serverExcludedTags = Array.isArray(data.tags) ? data.tags : tagsList;
                if (typeof onSaved === 'function') {
                    onSaved(serverExcludedTags);
                }
                return true;
            }
        }
        console.error('[ServerSync] Error response while saving excluded tags:', response.status);
    } catch (e) {
        console.error('[ServerSync] Error saving excluded tags to server:', e);
    }
    return false;
}

export async function loadSettingsFromServer() {
    if (settingsLoadPromise) return settingsLoadPromise;
    settingsLoadPromise = (async () => {
        try {
            const response = await fetch(API_ENDPOINTS.SETTINGS);
            if (response.ok) {
                const data = await response.json();
                if (data.ok && typeof data.settings === 'object') {
                    serverSettings = data.settings;
                    // Важны правки, которые уже были на диске до открытия
                    // страницы (пользователь перезагрузил её сразу после
                    // изменения). Значения по умолчанию, которые модули
                    // записали во время этой загрузки, не должны затирать
                    // данные сервера в новом браузере или после очистки.
                    const dirtyAtStart = settingsDirtyAtStart;
                    const hasLegacyViewedPosts = Object.prototype.hasOwnProperty.call(data.settings, 'r34_viewed_posts');
                    if (!dirtyAtStart) {
                        if (settingsSaveTimeout) {
                            clearTimeout(settingsSaveTimeout);
                            settingsSaveTimeout = null;
                        }
                        suppressSettingsSync = true;
                        try {
                            Object.keys(data.settings).forEach(key => {
                                if (isSettingsSyncKey(key)) {
                                    try {
                                        rawSetItem(key, data.settings[key]);
                                    } catch (e) {
                                        console.error('[ServerSync] Error restoring setting to localStorage:', key, e);
                                    }
                                }
                            });
                        } finally {
                            suppressSettingsSync = false;
                        }
                        settingsChangeSeq = 0;
                        rawRemoveItem(SETTINGS_DIRTY_KEY);
                    } else {
                        // Локальные правки ещё не ушли на сервер (например, страницу
                        // перезагрузили сразу после изменения). Оставляем их и
                        // отправляем на сервер, а не откатываем к старым значениям.
                        settingsLoadDone = true;
                        scheduleSettingsSave(0);
                    }
                    if (hasLegacyViewedPosts && !dirtyAtStart) {
                        const cleanedSettings = { ...data.settings };
                        delete cleanedSettings.r34_viewed_posts;
                        try {
                            const cleanupResponse = await fetch(API_ENDPOINTS.SETTINGS, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ settings: cleanedSettings })
                            });
                            if (!cleanupResponse.ok) {
                                console.error('[ServerSync] Failed to remove legacy viewed-post setting:', cleanupResponse.status);
                            } else {
                                const cleanupData = await cleanupResponse.json();
                                if (cleanupData.ok && typeof cleanupData.settings === 'object') {
                                    serverSettings = cleanupData.settings;
                                } else {
                                    console.error('[ServerSync] Server did not confirm removal of legacy viewed-post setting.');
                                }
                            }
                        } catch (e) {
                            console.error('[ServerSync] Failed to remove legacy viewed-post setting:', e);
                        }
                    }
                    settingsLoadDone = true;
                    return data.settings;
                }
            }
        } catch (e) {
            console.error('[ServerSync] Error loading settings from server:', e);
        }
        settingsLoadDone = true;
        if (settingsDirtyAtStart
                && localStorage.getItem(SETTINGS_DIRTY_KEY) === '1') {
            scheduleSettingsSave(0);
        }
        return {};
    })();
    try {
        return await settingsLoadPromise;
    } finally {
        settingsLoadPromise = null;
    }
}

export async function saveSettingsToServer(keepalive = false) {
    const seqAtStart = settingsChangeSeq;
    const allSettings = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (isSettingsSyncKey(key)) {
            allSettings[key] = localStorage.getItem(key);
        }
    }

    try {
        const body = JSON.stringify({ settings: allSettings });
        const options = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body
        };
        if (keepalive && body.length < KEEPALIVE_LIMIT) {
            options.keepalive = true;
        }
        const response = await fetch(API_ENDPOINTS.SETTINGS, options);
        if (response.ok) {
            const data = await response.json();
            if (data.ok) {
                serverSettings = data.settings;
                // Если пока шёл запрос, пользователь ничего не менял, —
                // на сервере теперь всё актуально.
                if (seqAtStart === settingsChangeSeq) {
                    rawRemoveItem(SETTINGS_DIRTY_KEY);
                }
                return true;
            }
        }
    } catch (e) {
        console.error('[ServerSync] Error saving settings to server:', e);
    }
    return false;
}

export async function loadTursoConfigFromServer() {
    try {
        const response = await fetch('/api/turso-config');
        if (response.ok) {
            const data = await response.json();
            if (data.ok && typeof data.config === 'object') {
                serverTursoConfig = data.config;
                if (data.config.turso_url !== undefined) {
                    rawSetItem('r34_turso_url', data.config.turso_url);
                }
                if (data.config.turso_token !== undefined) {
                    rawSetItem('r34_turso_token', data.config.turso_token);
                }
                return data.config;
            }
        }
    } catch (e) {
        console.error('[ServerSync] Error loading turso config from server:', e);
    }
    return { turso_url: '', turso_token: '' };
}

export async function saveTursoConfigToServer(url, token) {
    try {
        const response = await fetch('/api/turso-config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ turso_url: url, turso_token: token })
        });
        if (response.ok) {
            const data = await response.json();
            if (data.ok) {
                serverTursoConfig = data.config;
                return true;
            }
        }
    } catch (e) {
        console.error('[ServerSync] Error saving turso config to server:', e);
    }
    return false;
}

/**
 * Initializes automatic server synchronization hooks for localStorage
 */
export function initServerSync() {
    originalStorageSetItem = localStorage.setItem;
    originalStorageRemoveItem = localStorage.removeItem;
    settingsLoadDone = false;
    settingsDirtyAtStart = localStorage.getItem(SETTINGS_DIRTY_KEY) === '1';

    localStorage.setItem = function(key, value) {
        try {
            originalStorageSetItem.call(this, key, value);
        } catch (e) {
            if (StorageManager.isQuotaExceeded(e)) {
                console.warn('[ServerSync] LocalStorage quota exceeded. Cleaning up...', key);
                StorageManager.cleanup();
                try {
                    originalStorageSetItem.call(this, key, value);
                } catch (retryError) {
                    console.error('[ServerSync] LocalStorage still full after cleanup.', retryError);
                }
            } else {
                console.error('[ServerSync] LocalStorage setItem error:', e);
            }
        }

        if (!suppressSettingsSync && isSettingsSyncKey(key)) {
            settingsChangeSeq += 1;
            rawSetItem(SETTINGS_DIRTY_KEY, '1');
            // До первого ответа сервера не отправляем настройки: иначе
            // значения по умолчанию из нового браузера затрут остальные.
            if (settingsLoadDone) scheduleSettingsSave();
        }
    };

    localStorage.removeItem = function(key) {
        const existed = this.getItem(key);
        originalStorageRemoveItem.call(this, key);
        if (!suppressSettingsSync && isSettingsSyncKey(key) && existed !== null) {
            settingsChangeSeq += 1;
            rawSetItem(SETTINGS_DIRTY_KEY, '1');
            if (settingsLoadDone) scheduleSettingsSave();
        }
    };

    // Перезагрузка или закрытие вкладки: отправляем несохранённые правки,
    // чтобы после открытия страницы не вернулись старые значения.
    window.addEventListener('pagehide', flushPendingSettings);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushPendingSettings();
    });

    // Уборка мёртвых ключей прошлых версий и перенос старых имён настроек
    // (без r34_ они раньше не попадали в синхронизацию с сервером).
    for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (LEGACY_JUNK_KEYS.includes(key)
                || LEGACY_JUNK_PREFIXES.some(prefix => key.startsWith(prefix))) {
            rawRemoveItem(key);
        }
    }
    const legacyMeteredKey = localStorage.getItem('gameMeteredKey')
        || localStorage.getItem('hlMeteredKey');
    if (legacyMeteredKey && !localStorage.getItem('r34_metered_key')) {
        localStorage.setItem('r34_metered_key', legacyMeteredKey);
    }
    const legacyTrayCols = localStorage.getItem('puzzleTrayCols');
    if (legacyTrayCols && !localStorage.getItem('r34_tray_cols')) {
        localStorage.setItem('r34_tray_cols', legacyTrayCols);
    }
}
