import { dbSync, type DbSyncProvider } from '../../../shared/services/dbSync';
import { saveSyncConfigToServer } from '../../../shared/services/serverSync';
import { apiFetch } from '../../../shared/services/backend';

function getSelectedProvider(): DbSyncProvider {
    const el = document.getElementById('settingsDbProvider') as HTMLSelectElement | null;
    if (el) return el.value === 'custom_rest' ? 'custom_rest' : 'libsql';
    return localStorage.getItem('r34_db_provider') === 'custom_rest' ? 'custom_rest' : 'libsql';
}

export function applyDbSyncProviderHints(provider: DbSyncProvider): void {
    const urlInput = document.getElementById('settingsDbUrl') as HTMLInputElement | null;
    const hintEl = document.getElementById('settingsDbProviderHint');
    if (urlInput) {
        urlInput.placeholder =
            provider === 'custom_rest'
                ? 'http://192.168.1.10:8080/sync'
                : 'http://192.168.1.10:8080/v2/pipeline или https://db.example.com';
    }
    if (hintEl) {
        hintEl.textContent =
            provider === 'custom_rest'
                ? 'Для своего простого сервера: GET отдаёт {"favorites": [...], "puzzles": [...]}, а POST принимает {"type": "favorites"|"puzzles", ...}.'
                : 'Подходит для облачных баз libSQL (например Layerbase или Turso) и своего сервера sqld. Вставьте адрес базы и (если требуется) токен доступа.';
    }
}

export function applyDbSyncFieldsDisabled(enabled: boolean): void {
    const container = document.getElementById('settingsDbFieldsContainer');
    if (container) {
        container.classList.toggle('settings-control-disabled', !enabled);
    }
}

let dbSyncAbort: AbortController | null = null;

export function initAppearanceDbSync(): void {
    dbSyncAbort?.abort();
    dbSyncAbort = new AbortController();
    const { signal } = dbSyncAbort;

    const syncCheckbox = document.getElementById('settingsDbSyncCheckbox') as HTMLInputElement | null;
    const providerSelect = document.getElementById('settingsDbProvider') as HTMLSelectElement | null;
    const urlInput = document.getElementById('settingsDbUrl') as HTMLInputElement | null;
    const tokenInput = document.getElementById('settingsDbToken') as HTMLInputElement | null;
    const saveBtn = document.getElementById('settingsDbSaveBtn') as HTMLButtonElement | null;
    const statusMsg = document.getElementById('settingsDbStatusMsg');

    const readEnabled = (): boolean =>
        syncCheckbox
            ? syncCheckbox.checked
            : (localStorage.getItem('r34_db_sync_enabled') ??
                  localStorage.getItem('r34_turso_sync_enabled')) === 'true';

    const readUrl = (): string =>
        urlInput
            ? urlInput.value.trim()
            : (localStorage.getItem('r34_db_url') ?? localStorage.getItem('r34_turso_url') ?? '');

    const readToken = (): string =>
        tokenInput
            ? tokenInput.value.trim()
            : (localStorage.getItem('r34_db_token') ?? localStorage.getItem('r34_turso_token') ?? '');

    const setStatus = (text: string, tone: string): void => {
        if (!statusMsg) return;
        statusMsg.className = `settings-status-msg settings-status-msg--${tone}`;
        statusMsg.textContent = text;
    };

    applyDbSyncFieldsDisabled(readEnabled());

    if (providerSelect) {
        applyDbSyncProviderHints(getSelectedProvider());
        providerSelect.addEventListener('change', () => {
            const provider = getSelectedProvider();
            const enabled = readEnabled();
            const url = readUrl();
            const token = readToken();
            localStorage.setItem('r34_db_provider', provider);
            applyDbSyncProviderHints(provider);
            dbSync.updateSettings(enabled, url, token, provider);
            void saveSyncConfigToServer(url, token, provider, enabled);
        }, { signal });
    }

    if (syncCheckbox) {
        syncCheckbox.addEventListener('change', () => {
            const enabled = syncCheckbox.checked;
            const provider = getSelectedProvider();
            const url = readUrl();
            const token = readToken();
            localStorage.setItem('r34_db_sync_enabled', enabled ? 'true' : 'false');
            applyDbSyncFieldsDisabled(enabled);
            dbSync.updateSettings(enabled, url, token, provider);
            void saveSyncConfigToServer(url, token, provider, enabled);
            if (!enabled) {
                setStatus('Синхронизация выключена (данные хранятся только локально).', 'warning');
            } else if (url) {
                setStatus('Переключатель включён; сохраните настройки для проверки БД и загрузки данных.', 'warning');
            }
        }, { signal });
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            const provider = getSelectedProvider();
            const enabled = readEnabled();
            const url = readUrl();
            const token = readToken();

            saveBtn.disabled = true;
            setStatus('Сохранение...', 'accent');

            try {
                localStorage.setItem('r34_db_provider', provider);
                localStorage.setItem('r34_db_url', url);
                localStorage.setItem('r34_db_token', token);
                dbSync.updateSettings(enabled, url, token, provider);

                await saveSyncConfigToServer(url, token, provider, enabled);

                if (!url) {
                    setStatus('✓ Настройки синхронизации очищены!', 'success');
                    return;
                }

                setStatus('Проверка соединения...', 'accent');

                const testRes = await dbSync.testConnection(url, token, provider);
                if (testRes.ok) {
                    const detail = testRes.message ? ` ${testRes.message}` : '';
                    if (enabled) {
                        try {
                            setStatus('Проверка таблиц и загрузки данных...', 'accent');
                            const tablesReady = await dbSync.initializeTables();
                            if (!tablesReady) {
                                setStatus('Сервер доступен, но проверка таблиц/чтения SQL не прошла.', 'warning');
                                return;
                            }

                            const [favoritesResponse, puzzlesResponse] = await Promise.all([
                                apiFetch('/api/my-favorites', { cache: 'no-store' }),
                                apiFetch('/api/puzzle-completed', { cache: 'no-store' }),
                            ]);
                            if (!favoritesResponse.ok || !puzzlesResponse.ok) {
                                setStatus(
                                    `Подключение есть, но не удалось загрузить данные (избранное: HTTP ${favoritesResponse.status}, пазлы: HTTP ${puzzlesResponse.status}).`,
                                    'warning',
                                );
                                return;
                            }

                            const [favoritesData, puzzlesData] = await Promise.all([
                                favoritesResponse.json() as Promise<{
                                    favorites?: unknown[];
                                    syncError?: string;
                                }>,
                                puzzlesResponse.json() as Promise<{
                                    puzzles?: unknown[];
                                    syncError?: string;
                                }>,
                            ]);
                            const syncError = favoritesData.syncError || puzzlesData.syncError;
                            if (
                                syncError ||
                                !Array.isArray(favoritesData.favorites) ||
                                !Array.isArray(puzzlesData.puzzles)
                            ) {
                                setStatus(
                                    `Подключение есть, но синхронизация данных не прошла: ${syncError || 'неверный ответ API'}`,
                                    'warning',
                                );
                                return;
                            }
                            setStatus(
                                `✓ Синхронизация активна. Избранное: ${favoritesData.favorites.length}, пазлы: ${puzzlesData.puzzles.length}.${detail}`,
                                'success',
                            );
                        } catch (error) {
                            console.error('[DB Sync] Verification failed:', error);
                            setStatus(
                                `Подключение есть, но не удалось проверить загрузку: ${error instanceof Error ? error.message : String(error)}`,
                                'warning',
                            );
                        }
                    } else {
                        setStatus(`⚠ Соединение есть, но переключатель выключен.${detail}`, 'warning');
                    }
                } else {
                    setStatus(
                        'Настройки сохранены, но проверка БД не пройдена: ' + (testRes.error || 'проверьте параметры'),
                        'warning',
                    );
                }
            } catch (error) {
                console.error('[DB Sync] Settings verification failed:', error);
                setStatus(
                    `Не удалось проверить настройки: ${error instanceof Error ? error.message : String(error)}`,
                    'warning',
                );
            } finally {
                saveBtn.disabled = false;
            }
        }, { signal });
    }
}
