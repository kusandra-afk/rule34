import { tursoSync } from '../../tursoSync.js';
import { saveTursoConfigToServer } from '../../init/initServerSync.js';

export function initAppearanceTurso() {

    // 9. Turso sync settings
    const settingsTursoSyncCheckbox = document.getElementById('settingsTursoSyncCheckbox');
    const settingsTursoUrl = document.getElementById('settingsTursoUrl');
    const settingsTursoToken = document.getElementById('settingsTursoToken');
    const settingsTursoSaveBtn = document.getElementById('settingsTursoSaveBtn');
    const settingsTursoStatusMsg = document.getElementById('settingsTursoStatusMsg');

    if (settingsTursoSyncCheckbox) {
        settingsTursoSyncCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_turso_sync_enabled', settingsTursoSyncCheckbox.checked ? 'true' : 'false');
            tursoSync.updateSettings(
                settingsTursoSyncCheckbox.checked,
                localStorage.getItem('r34_turso_url') || '',
                localStorage.getItem('r34_turso_token') || ''
            );
        });
    }

    if (settingsTursoSaveBtn) {
        settingsTursoSaveBtn.addEventListener('click', async () => {
            const url = settingsTursoUrl ? settingsTursoUrl.value.trim() : '';
            const token = settingsTursoToken ? settingsTursoToken.value.trim() : '';
            const setTursoStatus = (text, tone) => {
                if (!settingsTursoStatusMsg) return;
                settingsTursoStatusMsg.className = `settings-status-msg settings-status-msg--${tone}`;
                settingsTursoStatusMsg.textContent = text;
            };
        
            settingsTursoSaveBtn.disabled = true;
            setTursoStatus('Сохранение...', 'accent');
        
            // Always update local storage and tursoSync instance
            localStorage.setItem('r34_turso_url', url);
            localStorage.setItem('r34_turso_token', token);
            tursoSync.updateSettings(
                localStorage.getItem('r34_turso_sync_enabled') === 'true',
                url,
                token
            );
        
            // Always save to server configuration
            await saveTursoConfigToServer(url, token);
        
            settingsTursoSaveBtn.disabled = false;
        
            if (!url || !token) {
                setTursoStatus('✓ Настройки Turso очищены!', 'success');
                return;
            }
        
            setTursoStatus('Проверка соединения с Turso...', 'accent');
        
            const testRes = await tursoSync.testConnection(url, token);
            if (testRes.ok) {
                setTursoStatus('✓ Настройки сохранены! Соединение с Turso успешно.', 'success');
                tursoSync.initializeTables();
            } else {
                setTursoStatus('✓ Сохранено! (' + (testRes.error || 'проверьте параметры') + ')', 'warning');
            }
        });
    }

}
