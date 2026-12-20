/**
 * Авто-скролл живого предпросмотра в настройках.
 *
 * Вынесен из appearanceSettings.ts: функция нужна и вкладкам (settingsTabs.ts),
 * и сбросу оформления, и закрытию окна настроек. Один владелец состояния
 * прокрутки — этот модуль.
 */
export interface DemoScrollOptions {
    mountLivePreview?: () => void;
}

export interface DemoScrollApi {
    startDemoScroll: () => void;
    stopDemoScroll: () => void;
}

export function initDemoScroll({ mountLivePreview }: DemoScrollOptions = {}): DemoScrollApi {
    let demoScrollInterval: number | null = null;
    let demoScrollDirection = 1; // 1 = down, -1 = up

    function stopDemoScrollImpl(): void {
        if (demoScrollInterval !== null) {
            cancelAnimationFrame(demoScrollInterval);
            demoScrollInterval = null;
        }
        const scrollBtn = document.getElementById('settingsDemoScrollBtn');
        if (scrollBtn) {
            scrollBtn.style.borderColor = 'var(--glass-border)';
            scrollBtn.style.color = '';
            const labelSpan = scrollBtn.querySelector('span');
            if (labelSpan) labelSpan.textContent = 'Авто-скролл';
            const iconSvg = scrollBtn.querySelector('svg');
            if (iconSvg) iconSvg.innerHTML = '<polygon points="5 3 19 12 5 21" fill="currentColor"></polygon>';
        }
    }

    function startDemoScrollImpl(): void {
        if (typeof mountLivePreview === 'function') mountLivePreview();
        const container = document.getElementById('settingsPreviewArea');
        if (!container) return;

        if (demoScrollInterval !== null) {
            stopDemoScrollImpl();
            return;
        }

        const scrollBtn = document.getElementById('settingsDemoScrollBtn');
        if (scrollBtn) {
            scrollBtn.style.borderColor = 'var(--accent)';
            scrollBtn.style.color = 'var(--accent)';
            const labelSpan = scrollBtn.querySelector('span');
            if (labelSpan) labelSpan.textContent = 'Стоп скролл';
            const iconSvg = scrollBtn.querySelector('svg');
            if (iconSvg) {
                iconSvg.innerHTML =
                    '<rect x="4" y="4" width="4" height="16" fill="currentColor"></rect><rect x="14" y="4" width="4" height="16" fill="currentColor"></rect>';
            }
        }

        let lastTime = performance.now();
        function step(time: number): void {
            if (demoScrollInterval === null) return;

            const area = document.getElementById('settingsPreviewArea');
            if (!area) {
                stopDemoScrollImpl();
                return;
            }

            const maxScroll = area.scrollHeight - area.clientHeight;
            if (maxScroll <= 0) {
                demoScrollInterval = requestAnimationFrame(step);
                return;
            }

            const delta = (time - lastTime) * 0.05;
            lastTime = time;

            let current = area.scrollTop;
            if (demoScrollDirection === 1) {
                current += delta;
                if (current >= maxScroll) {
                    current = maxScroll;
                    demoScrollDirection = -1;
                }
            } else {
                current -= delta;
                if (current <= 0) {
                    current = 0;
                    demoScrollDirection = 1;
                }
            }
            area.scrollTop = current;

            demoScrollInterval = requestAnimationFrame(step);
        }
        demoScrollInterval = requestAnimationFrame(step);
    }

    const settingsDemoScrollBtn = document.getElementById('settingsDemoScrollBtn');
    if (settingsDemoScrollBtn) {
        settingsDemoScrollBtn.addEventListener('click', () => {
            if (demoScrollInterval !== null) {
                stopDemoScrollImpl();
            } else {
                startDemoScrollImpl();
            }
        });
    }

    return {
        startDemoScroll: startDemoScrollImpl,
        stopDemoScroll: stopDemoScrollImpl
    };
}
