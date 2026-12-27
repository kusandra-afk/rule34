/**
 * Server Settings & Excluded Tags Synchronization Module
 */

import { StorageManager } from './storage';
import { API_ENDPOINTS } from '../config/constants';
import { apiFetch } from './backend';

export type DbSyncProvider = 'libsql' | 'custom_rest';

export interface SyncConfig {
    provider?: DbSyncProvider;
    url: string;
    token: string;
    enabled?: boolean | null;
}

let serverExcludedTags: string[] = [];
let serverSettings: Record<string, string> | null = null;
let serverSyncConfig: SyncConfig | null = null;
let settingsSaveTimeout: ReturnType<typeof setTimeout> | null = null;
let settingsLoadPromise: Promise<Record<string, string>> | null = null;
let suppressSettingsSync = false;
let originalStorageSetItem: typeof localStorage.setItem | null = null;
let originalStorageRemoveItem: typeof localStorage.removeItem | null = null;
let settingsChangeSeq = 0;
let settingsLoadDone = false;
let settingsDirtyAtStart = false;

const SETTINGS_DIRTY_KEY = 'r34_settings_dirty';
const SETTINGS_SAVE_DELAY = 250;
const KEEPALIVE_LIMIT = 60000;
const LEGACY_JUNK_PREFIXES = ['r34_r34_'];
const LEGACY_JUNK_KEYS = ['r34_style_before'];

const SETTINGS_SYNC_EXCLUDE_PREFIXES = [
    'r34_web_',
    'r34_duration_',
    'r34_video_position_',
    'liked_',
    'r34_tagtype_',
    'r34_puzzle_',
    'r34_solved_',
    'r34_tagcnt_',
    'r34_r34_',
    'r34_style_before',
    'r34_expert_--accent',
    'r34_expert_--body-bg',
    'r34_expert_--dark',
    'r34_expert_--light',
];

const SETTINGS_SYNC_EXCLUDE_KEYS = new Set<string>([
    'r34_active_tags',
    'r34_db_sync_enabled',
    'r34_db_provider',
    'r34_db_url',
    'r34_db_token',
    'r34_turso_url',
    'r34_turso_token',
    'r34_turso_sync_enabled',
    'r34_turn_config',
    'r34_signaling_config',
    'r34_relay_key',
    'r34_metered_key',
    'r34_viewed_posts',
    'r34_ignore_excluded_tags',
    'r34_ignore_included_tags',
    'r34_festive_quality',
    'r34_festive_auto_downgrade',
    SETTINGS_DIRTY_KEY,
]);

function rawSetItem(key: string, value: string): void {
    const setter = originalStorageSetItem || localStorage.setItem;
    setter.call(localStorage, key, value);
}

function rawRemoveItem(key: string): void {
    const remover = originalStorageRemoveItem || localStorage.removeItem;
    remover.call(localStorage, key);
}

function scheduleSettingsSave(delay: number = SETTINGS_SAVE_DELAY): void {
    if (settingsSaveTimeout) clearTimeout(settingsSaveTimeout);
    settingsSaveTimeout = setTimeout(() => {
        settingsSaveTimeout = null;
        void saveSettingsToServer(false);
    }, delay);
}

function flushPendingSettings(): void {
    if (!settingsLoadDone && !settingsDirtyAtStart) return;
    if (localStorage.getItem(SETTINGS_DIRTY_KEY) !== '1') return;
    if (settingsSaveTimeout) {
        clearTimeout(settingsSaveTimeout);
        settingsSaveTimeout = null;
    }
    void saveSettingsToServer(true);
}

export const getSavedExcludedTags = (): string[] => {
    return Array.isArray(serverExcludedTags) ? serverExcludedTags : [];
};

const getServerSettings = (): Record<string, string> | null => serverSettings;
const getServerSyncConfig = (): SyncConfig | null => serverSyncConfig;

export const saveSavedExcludedTags = async (tagsList: string[]): Promise<void> => {
    const normalizedTags = (Array.isArray(tagsList) ? tagsList : [])
        .map((tag) => String(tag || '').trim())
        .filter(Boolean);
    await saveExcludedTagsToServer(normalizedTags);
};

function isSettingsSyncKey(key: string | null): key is string {
    return (
        Boolean(key) &&
        key!.startsWith('r34_') &&
        !SETTINGS_SYNC_EXCLUDE_KEYS.has(key!) &&
        !SETTINGS_SYNC_EXCLUDE_PREFIXES.some((prefix) => key!.startsWith(prefix))
    );
}

export async function loadExcludedTagsFromServer(
    onLoaded?: (tags: string[]) => void,
): Promise<string[]> {
    try {
        const response = await apiFetch(API_ENDPOINTS.EXCLUDED_TAGS);
        if (response.ok) {
            const data = (await response.json()) as { ok?: boolean; tags?: string[] };
            if (data.ok && Array.isArray(data.tags)) {
                serverExcludedTags = data.tags;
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

async function saveExcludedTagsToServer(
    tagsList: string[],
    onSaved?: (tags: string[]) => void,
): Promise<boolean> {
    rawSetItem('r34_excluded_tags', JSON.stringify(tagsList));

    try {
        const response = await apiFetch(API_ENDPOINTS.EXCLUDED_TAGS, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: tagsList }),
        });
        if (response.ok) {
            const data = (await response.json()) as { ok?: boolean; tags?: string[] };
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

export async function loadSettingsFromServer(): Promise<Record<string, string>> {
    if (settingsLoadPromise) return settingsLoadPromise;
    settingsLoadPromise = (async () => {
        try {
        const response = await apiFetch(API_ENDPOINTS.SETTINGS);
            if (response.ok) {
                const data = (await response.json()) as {
                    ok?: boolean;
                    settings?: Record<string, string>;
                };
                if (data.ok && data.settings && typeof data.settings === 'object') {
                    serverSettings = data.settings;
                    const dirtyAtStart = settingsDirtyAtStart;
                    const hasLegacyViewedPosts = Object.prototype.hasOwnProperty.call(
                        data.settings,
                        'r34_viewed_posts',
                    );
                    if (!dirtyAtStart) {
                        if (settingsSaveTimeout) {
                            clearTimeout(settingsSaveTimeout);
                            settingsSaveTimeout = null;
                        }
                        suppressSettingsSync = true;
                        try {
                            Object.keys(data.settings).forEach((key) => {
                                if (isSettingsSyncKey(key)) {
                                    try {
                                        rawSetItem(key, data.settings![key]);
                                    } catch (e) {
                                        console.error(
                                            '[ServerSync] Error restoring setting to localStorage:',
                                            key,
                                            e,
                                        );
                                    }
                                }
                            });
                        } finally {
                            suppressSettingsSync = false;
                        }
                        settingsChangeSeq = 0;
                        rawRemoveItem(SETTINGS_DIRTY_KEY);
                    } else {
                        settingsLoadDone = true;
                        scheduleSettingsSave(0);
                    }
                    if (hasLegacyViewedPosts && !dirtyAtStart) {
                        const cleanedSettings: Record<string, string> = { ...data.settings };
                        delete cleanedSettings.r34_viewed_posts;
                        try {
                            const cleanupResponse = await apiFetch(API_ENDPOINTS.SETTINGS, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ settings: cleanedSettings }),
                            });
                            if (!cleanupResponse.ok) {
                                console.error(
                                    '[ServerSync] Failed to remove legacy viewed-post setting:',
                                    cleanupResponse.status,
                                );
                            } else {
                                const cleanupData = (await cleanupResponse.json()) as {
                                    ok?: boolean;
                                    settings?: Record<string, string>;
                                };
                                if (cleanupData.ok && typeof cleanupData.settings === 'object') {
                                    serverSettings = cleanupData.settings;
                                } else {
                                    console.error(
                                        '[ServerSync] Server did not confirm removal of legacy viewed-post setting.',
                                    );
                                }
                            }
                        } catch (e) {
                            console.error(
                                '[ServerSync] Failed to remove legacy viewed-post setting:',
                                e,
                            );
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
        if (settingsDirtyAtStart && localStorage.getItem(SETTINGS_DIRTY_KEY) === '1') {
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

export async function saveSettingsToServer(keepalive = false): Promise<boolean> {
    const seqAtStart = settingsChangeSeq;
    const allSettings: Record<string, string | null> = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (isSettingsSyncKey(key)) {
            allSettings[key] = localStorage.getItem(key);
        }
    }

    try {
        const body = JSON.stringify({ settings: allSettings });
        const options: RequestInit = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
        };
        if (keepalive && body.length < KEEPALIVE_LIMIT) {
            options.keepalive = true;
        }
        const response = await apiFetch(API_ENDPOINTS.SETTINGS, options);
        if (response.ok) {
            const data = (await response.json()) as {
                ok?: boolean;
                settings?: Record<string, string>;
            };
            if (data.ok) {
                serverSettings = data.settings ?? null;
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

export async function loadSyncConfigFromServer(): Promise<SyncConfig> {
    try {
        const response = await apiFetch('/api/sync-config');
        if (response.ok) {
            const data = (await response.json()) as {
                ok?: boolean;
                config?: {
                    provider?: DbSyncProvider;
                    url?: string;
                    token?: string;
                    enabled?: boolean | null;
                    turso_url?: string;
                    turso_token?: string;
                };
            };
            if (data.ok && data.config && typeof data.config === 'object') {
                const provider: DbSyncProvider =
                    data.config.provider === 'custom_rest' ? 'custom_rest' : 'libsql';
                const url = data.config.url ?? data.config.turso_url ?? '';
                const token = data.config.token ?? data.config.turso_token ?? '';
                const enabled =
                    typeof data.config.enabled === 'boolean' ? data.config.enabled : null;
                const cfg: SyncConfig = { provider, url, token, enabled };
                serverSyncConfig = cfg;
                rawSetItem('r34_db_provider', provider);
                rawSetItem('r34_db_url', url);
                rawSetItem('r34_db_token', token);
                if (typeof enabled === 'boolean') {
                    rawSetItem('r34_db_sync_enabled', enabled ? 'true' : 'false');
                }
                return cfg;
            }
        }
    } catch (e) {
        console.error('[ServerSync] Error loading sync config from server:', e);
    }
    return { provider: 'libsql', url: '', token: '', enabled: null };
}

export async function saveSyncConfigToServer(
    url: string,
    token: string,
    provider: DbSyncProvider = 'libsql',
    enabled?: boolean,
): Promise<boolean> {
    try {
        const body: Record<string, unknown> = { provider, url, token };
        if (typeof enabled === 'boolean') {
            body.enabled = enabled;
        }
        const response = await apiFetch('/api/sync-config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (response.ok) {
            const data = (await response.json()) as { ok?: boolean; config?: SyncConfig };
            if (data.ok) {
                serverSyncConfig = data.config ?? null;
                return true;
            }
        }
    } catch (e) {
        console.error('[ServerSync] Error saving sync config to server:', e);
    }
    return false;
}

export function initServerSync(): void {
    if (originalStorageSetItem) return;
    originalStorageSetItem = localStorage.setItem;
    originalStorageRemoveItem = localStorage.removeItem;
    settingsLoadDone = false;
    settingsDirtyAtStart = localStorage.getItem(SETTINGS_DIRTY_KEY) === '1';

    localStorage.setItem = function (this: Storage, key: string, value: string): void {
        try {
            originalStorageSetItem!.call(this, key, value);
        } catch (e) {
            if (StorageManager.isQuotaExceeded(e)) {
                console.warn('[ServerSync] LocalStorage quota exceeded. Cleaning up...', key);
                StorageManager.cleanup();
                try {
                    originalStorageSetItem!.call(this, key, value);
                } catch (retryError) {
                    console.error(
                        '[ServerSync] LocalStorage still full after cleanup.',
                        retryError,
                    );
                }
            } else {
                console.error('[ServerSync] LocalStorage setItem error:', e);
            }
        }

        if (!suppressSettingsSync && isSettingsSyncKey(key)) {
            settingsChangeSeq += 1;
            rawSetItem(SETTINGS_DIRTY_KEY, '1');
            if (settingsLoadDone) scheduleSettingsSave();
        }
    };

    localStorage.removeItem = function (this: Storage, key: string): void {
        const existed = this.getItem(key);
        originalStorageRemoveItem!.call(this, key);
        if (!suppressSettingsSync && isSettingsSyncKey(key) && existed !== null) {
            settingsChangeSeq += 1;
            rawSetItem(SETTINGS_DIRTY_KEY, '1');
            if (settingsLoadDone) scheduleSettingsSave();
        }
    };

    window.addEventListener('pagehide', flushPendingSettings);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushPendingSettings();
    });

    for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (
            LEGACY_JUNK_KEYS.includes(key) ||
            LEGACY_JUNK_PREFIXES.some((prefix) => key.startsWith(prefix))
        ) {
            rawRemoveItem(key);
        }
    }
    const legacyRelayKey =
        localStorage.getItem('r34_metered_key') ||
        localStorage.getItem('gameMeteredKey') ||
        localStorage.getItem('hlMeteredKey');
    if (legacyRelayKey && !localStorage.getItem('r34_relay_key')) {
        localStorage.setItem('r34_relay_key', legacyRelayKey);
    }
    const legacyTrayCols = localStorage.getItem('puzzleTrayCols');
    if (legacyTrayCols && !localStorage.getItem('r34_tray_cols')) {
        localStorage.setItem('r34_tray_cols', legacyTrayCols);
    }
}
