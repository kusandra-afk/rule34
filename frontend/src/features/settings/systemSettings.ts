import { setRangeGradient } from '../../shared/utils/utils';
import { icon } from '../../shared/utils/icons';
import { showConfirmModal } from '../../modals/confirmModal';
import { showToast } from '../../shared/utils/toast';
import { IS_WEB } from '../../shared/runtime';
import { clearWebCredentials } from '../../shared/services/webCreds';
import {
    initBackupSettings,
    type BackupGalleryControllerLike,
    type BackupTagSearchLike
} from './backupSettings';

export interface SystemSettingsOptions {
    getTagSearch?: () => BackupTagSearchLike | null;
    getGalleryController?: () => BackupGalleryControllerLike | null;
}

// Очистка кэша. Раньше это был localStorage.clear() + sessionStorage.clear(),
// то есть полный сброс ВСЕГО приложения: избранное, рекорды пазлов, вход,
// настройки синхронизации БД и темы — стирались без предупреждения. Теперь чистим
// только настоящий кэш (длительность видео, позиции воспроизведения, кэш
// API), а пользовательские данные и настройки не трогаем.
const CACHE_KEY_PREFIXES = [
    'r34_duration_',
    'r34_video_position_',
    'r34_video_position_ts_',
    'api_cache_',
    'r34_tagcnt_',
    'r34_tagtype_'
];

function clearCacheKeys(): number {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (CACHE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
    return keysToRemove.length;
}

let infoHelpAbort: AbortController | null = null;

export function initSystemSettings(options: SystemSettingsOptions = {}): void {
    const settingsClearCacheBtn = document.getElementById('settingsClearCacheBtn') as HTMLButtonElement | null;

    initBackupSettings({
        getTagSearch: options.getTagSearch,
        getGalleryController: options.getGalleryController
    });

    infoHelpAbort?.abort();
    infoHelpAbort = new AbortController();
    const { signal } = infoHelpAbort;

    // 11. Кнопка сброса настроек API (во вкладке «Система и отладка»)
    const settingsResetApiBtn = document.getElementById('settingsResetApiBtn');
    if (settingsResetApiBtn) {
        settingsResetApiBtn.addEventListener('click', async () => {
            const confirmed = await showConfirmModal(
                'Сбросить параметры API',
                'Вы уверены, что хотите сбросить настройки API к значениям по умолчанию?'
            );
            if (!confirmed) {
                return;
            }

            const apiDefaults: Record<string, string> = {
                r34_api_limit: '40',
                r34_api_timeout: '15',
                r34_api_retries: '3',
                r34_api_retry_delay: '2'
            };

            Object.keys(apiDefaults).forEach((key) => localStorage.setItem(key, apiDefaults[key]));

            const apiInputs: Array<{ id: string; value: string; textId?: string; text?: string }> = [
                { id: 'settingsApiLimitInput', value: '40', textId: 'settingsApiLimitValue', text: '40' },
                { id: 'settingsApiLimitManual', value: '40' },
                { id: 'settingsApiTimeoutInput', value: '15', textId: 'settingsApiTimeoutValue', text: '15с' },
                { id: 'settingsApiTimeoutManual', value: '15' },
                { id: 'settingsApiRetriesInput', value: '3', textId: 'settingsApiRetriesValue', text: '3' },
                { id: 'settingsApiRetriesManual', value: '3' },
                { id: 'settingsApiRetryDelayInput', value: '2', textId: 'settingsApiRetryDelayValue', text: '2с' },
                { id: 'settingsApiRetryDelayManual', value: '2' }
            ];

            apiInputs.forEach((item) => {
                const el = document.getElementById(item.id) as HTMLInputElement | null;
                if (el) {
                    el.value = item.value;
                    if (item.id.includes('Input')) {
                        setRangeGradient(el);
                    }
                }
                if (item.textId && item.text !== undefined) {
                    const txtEl = document.getElementById(item.textId);
                    if (txtEl) txtEl.textContent = item.text;
                }
            });

            showToast('Настройки API сброшены к значениям по умолчанию', 'success');
        }, { signal });
    }

    // Кнопка выхода из аккаунта
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            const confirmed = await showConfirmModal('Выход из аккаунта', 'Вы уверены, что хотите выйти из аккаунта?');
            if (confirmed) {
                if (IS_WEB) {
                    clearWebCredentials();
                    window.location.replace('login.html');
                } else {
                    window.location.href = '/logout';
                }
            }
        }, { signal });
    }

    if (settingsClearCacheBtn) {
        settingsClearCacheBtn.addEventListener('click', async () => {
            const confirmed = await showConfirmModal(
                'Очистить кэш',
                'Будут удалены закэшированные длительности видео, позиции воспроизведения и кэш API. Избранное, рекорды пазлов, вход и настройки останутся нетронутыми.',
                { confirmLabel: 'Очистить' }
            );
            if (!confirmed) return;

            let removed = 0;
            try {
                removed = clearCacheKeys();
            } catch (e) {
                console.error('Error clearing cache keys:', e);
            }
            try {
                sessionStorage.clear();
            } catch (e) {
                console.error('Error clearing sessionStorage:', e);
            }

            settingsClearCacheBtn.innerHTML = `Очищено (${removed}) ` + icon('checkmark', { size: 16 });
            settingsClearCacheBtn.style.background = 'rgba(52, 227, 154, 0.15)';
            settingsClearCacheBtn.style.borderColor = '#2ed573';
            settingsClearCacheBtn.style.color = '#2ed573';

            setTimeout(() => {
                settingsClearCacheBtn.textContent = 'Очистить';
                settingsClearCacheBtn.style.background = '';
                settingsClearCacheBtn.style.borderColor = '';
                settingsClearCacheBtn.style.color = '';
            }, 2000);
        }, { signal });
    }

    // Инструкции (кнопки с восклицательным знаком)

    const closeAllInfoHelpBoxes = (): void => {
        document.querySelectorAll<HTMLElement>('.info-help-box').forEach((box) => {
            box.style.display = 'none';
            box.classList.add('r34-hidden');
        });
        document.querySelectorAll('.info-btn').forEach((btn) => {
            btn.setAttribute('aria-expanded', 'false');
        });
    };

    document.querySelectorAll<HTMLElement>('.info-btn').forEach((btn) => {
        const key = btn.getAttribute('data-info');
        const targetBox = key ? document.getElementById(`info-${key}`) : null;
        if (key) btn.setAttribute('aria-controls', `info-${key}`);
        btn.setAttribute('aria-expanded', 'false');
        if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', 'Подробнее о настройке');

        btn.addEventListener(
            'click',
            (e: MouseEvent) => {
                e.stopPropagation();
                if (!targetBox) return;
                const isHidden =
                    targetBox.classList.contains('r34-hidden') ||
                    targetBox.style.display === 'none' ||
                    getComputedStyle(targetBox).display === 'none';
                closeAllInfoHelpBoxes();
                if (isHidden) {
                    targetBox.classList.remove('r34-hidden');
                    targetBox.style.display = 'block';
                    btn.setAttribute('aria-expanded', 'true');
                }
            },
            { signal },
        );
    });

    // Закрытие подсказок при клике в любое место
    document.addEventListener('click', closeAllInfoHelpBoxes, { signal });
}
