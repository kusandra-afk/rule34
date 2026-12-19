import { setRangeGradient } from '../utils.js';
import { icon } from '../icons.js';
import { showConfirmModal } from '../modals/confirmModal.js?v=1.0.1';
import { showToast } from '../utils/toast.js';
import { initBackupSettings } from './backupSettings.js?v=1.0.2';

const settingsClearCacheBtn = document.getElementById('settingsClearCacheBtn');

export function initSystemSettings(options = {}) {
initBackupSettings({
    getTagSearch: options.getTagSearch,
    getGalleryController: options.getGalleryController
});
// 11. Кнопка сброса настроек API (во вкладке «Система и отладка»)
const settingsResetApiBtn = document.getElementById('settingsResetApiBtn') || document.getElementById('settingsResetBtn');
if (settingsResetApiBtn) {
    settingsResetApiBtn.addEventListener('click', async () => {
        const confirmed = await showConfirmModal('Сбросить параметры API', 'Вы уверены, что хотите сбросить настройки API к значениям по умолчанию?');
        if (!confirmed) {
            return;
        }

        const apiDefaults = {
            'r34_api_limit': '40',
            'r34_api_timeout': '15',
            'r34_api_retries': '3',
            'r34_api_retry_delay': '2'
        };

        Object.keys(apiDefaults).forEach(key => localStorage.setItem(key, apiDefaults[key]));

        const apiInputs = [
            { id: 'settingsApiLimitInput', value: '40', textId: 'settingsApiLimitValue', text: '40' },
            { id: 'settingsApiLimitManual', value: '40' },
            { id: 'settingsApiTimeoutInput', value: '15', textId: 'settingsApiTimeoutValue', text: '15с' },
            { id: 'settingsApiTimeoutManual', value: '15' },
            { id: 'settingsApiRetriesInput', value: '3', textId: 'settingsApiRetriesValue', text: '3' },
            { id: 'settingsApiRetriesManual', value: '3' },
            { id: 'settingsApiRetryDelayInput', value: '2', textId: 'settingsApiRetryDelayValue', text: '2с' },
            { id: 'settingsApiRetryDelayManual', value: '2' }
        ];

        apiInputs.forEach(item => {
            const el = document.getElementById(item.id);
            if (el) {
                el.value = item.value;
                if (item.id.includes('Input') && typeof setRangeGradient === 'function') {
                    setRangeGradient(el);
                }
            }
            if (item.textId) {
                const txtEl = document.getElementById(item.textId);
                if (txtEl) txtEl.textContent = item.text;
            }
        });

        showToast('Настройки API сброшены к значениям по умолчанию', 'success');
    });
}

// Кнопка выхода из аккаунта
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const confirmed = await showConfirmModal('Выход из аккаунта', 'Вы уверены, что хотите выйти из аккаунта?');
        if (confirmed) {
            window.location.href = '/logout';
        }
    });
}

// Очистка кэша. Раньше это был localStorage.clear() + sessionStorage.clear(),
// то есть полный сброс ВСЕГО приложения: избранное, рекорды пазлов, вход,
// настройки Turso и темы — стирались без предупреждения. Теперь чистим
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

function clearCacheKeys() {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (CACHE_KEY_PREFIXES.some(prefix => key.startsWith(prefix))) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
    return keysToRemove.length;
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
    });
}

// Инструкции (кнопки с восклицательным знаком)
const closeAllInfoHelpBoxes = () => {
    document.querySelectorAll('.info-help-box').forEach(box => {
        box.style.display = 'none';
    });
    document.querySelectorAll('.info-btn').forEach(btn => {
        btn.setAttribute('aria-expanded', 'false');
    });
};

document.querySelectorAll('.info-btn').forEach(btn => {
    const key = btn.getAttribute('data-info');
    const targetBox = document.getElementById(`info-${key}`);
    if (key) btn.setAttribute('aria-controls', `info-${key}`);
    btn.setAttribute('aria-expanded', 'false');
    if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', 'Подробнее о настройке');

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (targetBox) {
            const isHidden = targetBox.style.display === 'none' || !targetBox.style.display;
            closeAllInfoHelpBoxes();
            if (isHidden) {
                targetBox.style.display = 'block';
                btn.setAttribute('aria-expanded', 'true');
            }
        }
    });
});

// Закрытие подсказок при клике в любое место
document.addEventListener('click', closeAllInfoHelpBoxes);
}
