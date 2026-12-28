/**
 * Блок «Версия приложения» в настройках.
 *
 * Работает только в APK: оболочка подключает window.R34AppUpdate.
 * В браузере блока нет — там версию приложения проверять не у чего.
 */
import { showConfirmModal } from '../../modals/confirmModal';
import { initWhatsNewModal } from '../../modals/whatsNewModal';

export function initAppUpdate(): void {
    const section = document.getElementById('settingsAppUpdateSection');
    const row = document.getElementById('settingsAppVersionRow');
    const versionEl = document.getElementById('settingsAppVersionValue');
    const button = document.getElementById('settingsCheckUpdateBtn') as HTMLButtonElement | null;
    const statusEl = document.getElementById('settingsUpdateStatusMsg');

    const bridge = window.R34AppUpdate;
    if (!section || !row || !button) return;
    if (!bridge || typeof bridge.checkForUpdate !== 'function') return;

    section.classList.remove('r34-hidden');
    row.classList.remove('r34-hidden');
    // Метка для CSS: ниже скрыты настройки, которые нужны только на ПК.
    document.documentElement.classList.add('r34-apk');

    let bridgeVersion = '';
    try {
        bridgeVersion = String(bridge.getVersion?.() || '');
    } catch {
        bridgeVersion = '';
    }

    // «Что нового» — только в APK и только после обновления версии.
    // Оболочка сама отличает обновление от первой установки, берёт
    // описание релиза с GitHub и присылает его в window.r34WhatsNew.
    const whatsNew = initWhatsNewModal();
    window.r34WhatsNew = (data) => {
        if (!data || !data.ok || !data.notes) return;
        const version = data.version || bridgeVersion;
        if (whatsNew.showWhatsNew(data.notes, version)) {
            window.R34AppUpdate?.markWhatsNewShown?.(version);
        }
    };
    try {
        if (typeof bridge.checkWhatsNew === 'function') {
            bridge.checkWhatsNew();
        }
    } catch {
        // Нет метода в старой оболочке — окно не показываем.
    }

    if (versionEl) {
        versionEl.textContent = bridgeVersion || '—';
    }

    const setStatus = (text: string, color?: string): void => {
        if (!statusEl) return;
        statusEl.style.color = color || 'var(--accent)';
        statusEl.textContent = text || '';
    };

    const enableButton = (): void => {
        button.disabled = false;
        button.style.opacity = '1';
        button.textContent = 'Проверить обновления';
    };

    // Ответ оболочки на проверку версии.
    window.r34UpdateResult = async (data) => {
        enableButton();
        if (!data || !data.ok) {
            setStatus(
                data && data.error ? data.error : 'Не удалось проверить обновления',
                'var(--danger, #ef4444)'
            );
            return;
        }
        if (!data.update) {
            setStatus('Установлена последняя версия', 'var(--success, #10b981)');
            return;
        }
        setStatus('Доступна версия ' + data.latest, 'var(--accent)');

        const sizeMb = data.size ? (data.size / (1024 * 1024)).toFixed(1) + ' МБ' : '';
        const message =
            'Новая версия: ' +
            data.latest +
            (sizeMb ? ' (' + sizeMb + ')' : '') +
            '. Приложение скачает файл и откроет установщик. Настройки и вход сохранятся.';
        const agreed = await showConfirmModal('Доступно обновление', message, {
            confirmLabel: 'Скачать и установить',
            details: data.notes || '',
            detailsLabel: 'Подробнее об обновлении'
        });
        if (!agreed) {
            setStatus('Обновление отменено', 'var(--text-secondary)');
            return;
        }
        setStatus('Скачивание… 0%', 'var(--accent)');
        try {
            bridge.downloadUpdate(data.url || '');
        } catch {
            setStatus('Не удалось начать скачивание', 'var(--danger, #ef4444)');
        }
    };

    // Ход скачивания и установки.
    window.r34UpdateStatus = (data) => {
        const state = data && data.state;
        if (state === 'downloading') {
            setStatus('Скачивание… ' + (data?.percent || 0) + '%', 'var(--accent)');
        } else if (state === 'need-permission') {
            setStatus('Разрешите установку приложений и вернитесь в приложение', 'var(--warning, #f59e0b)');
        } else if (state === 'installing') {
            setStatus('Установщик открыт', 'var(--success, #10b981)');
        } else if (state === 'error') {
            setStatus(data?.message || 'Не удалось скачать обновление', 'var(--danger, #ef4444)');
        }
    };

    button.addEventListener('click', () => {
        button.disabled = true;
        button.style.opacity = '0.6';
        button.textContent = 'Проверка…';
        setStatus('Проверка обновлений…', 'var(--accent)');
        try {
            bridge.checkForUpdate();
        } catch {
            enableButton();
            setStatus('Не удалось проверить обновления', 'var(--danger, #ef4444)');
        }
    });
}
