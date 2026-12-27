import { SafeScreen } from './safeScreen';
import { isSafeScreenActive, setSafeScreen } from '../../shared/state/safeScreenState';
import { setToastSuppressor } from '../../shared/utils/toast';

export function initSafeScreen(): SafeScreen {
    const safeScreen = new SafeScreen();
    setSafeScreen(safeScreen);
    setToastSuppressor(isSafeScreenActive);

    const safeScreenTestBtn = document.getElementById('safeScreenTestBtn');
    const safeScreenUploadBtn = document.getElementById('safeScreenUploadBtn');
    const safeScreenFileInput = document.getElementById(
        'safeScreenFileInput',
    ) as HTMLInputElement | null;
    const safeScreenUploadStatus = document.getElementById('safeScreenUploadStatus');
    const safeScreenHotkeyDisplay = document.getElementById('safeScreenHotkeyDisplay');
    const safeScreenChangeHotkeyBtn = document.getElementById(
        'safeScreenChangeHotkeyBtn',
    ) as HTMLButtonElement | null;
    const safeScreenFileList = document.getElementById('safeScreenFileList');

    const checkMobileSafeScreen = () => {
        const safeBlock = document.getElementById('safeScreenSettingsBlock');
        if (!safeBlock) return;
        const isMobile =
            /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
                navigator.userAgent,
            ) ||
            ('ontouchstart' in window && window.innerWidth <= 900) ||
            window.innerWidth <= 768;
        if (isMobile) {
            safeBlock.classList.add('mobile-disabled');
        } else {
            safeBlock.classList.remove('mobile-disabled');
        }
    };
    checkMobileSafeScreen();
    window.addEventListener('resize', checkMobileSafeScreen);

    if (safeScreenHotkeyDisplay) {
        safeScreenHotkeyDisplay.textContent = safeScreen.formatHotkey();
    }

    if (safeScreenChangeHotkeyBtn) {
        safeScreenChangeHotkeyBtn.onclick = () => {
            safeScreen.startHotkeyRecording(safeScreenChangeHotkeyBtn, safeScreenHotkeyDisplay);
        };
    }

    if (safeScreenFileList) {
        void safeScreen.renderFileListContainer(safeScreenFileList);
    }

    if (safeScreenTestBtn) {
        safeScreenTestBtn.onclick = () => {
            void safeScreen.trigger();
        };
    }

    if (safeScreenUploadBtn && safeScreenFileInput) {
        safeScreenUploadBtn.onclick = () => {
            safeScreenFileInput.click();
        };

        safeScreenFileInput.onchange = async () => {
            if (safeScreenFileInput.files && safeScreenFileInput.files.length > 0) {
                if (safeScreenUploadStatus) {
                    safeScreenUploadStatus.style.color = '#ff8a00';
                    safeScreenUploadStatus.textContent = 'Загрузка...';
                }
                const count = await safeScreen.uploadFiles(safeScreenFileInput);
                if (safeScreenUploadStatus) {
                    safeScreenUploadStatus.style.color = '#2ecc71';
                    safeScreenUploadStatus.textContent = `Загружено: ${count}`;
                    setTimeout(() => {
                        safeScreenUploadStatus.textContent = '';
                    }, 4000);
                }
                safeScreenFileInput.value = '';
                if (safeScreenFileList) {
                    void safeScreen.renderFileListContainer(safeScreenFileList);
                }
            }
        };
    }

    return safeScreen;
}
