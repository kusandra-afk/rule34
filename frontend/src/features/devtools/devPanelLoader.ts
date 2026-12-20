import type { DevPanel, DevPanelOptions } from './devPanel';

let devPanelInstance: DevPanel | null = null;
let loadPromise: Promise<DevPanel> | null = null;
let lastOptions: DevPanelOptions = {};

export async function ensureDevPanel(options: DevPanelOptions = {}): Promise<DevPanel> {
    if (options.getGallery) {
        lastOptions = options;
    }
    if (devPanelInstance) {
        return devPanelInstance;
    }
    if (!loadPromise) {
        loadPromise = import('./devPanel')
            .then(({ DevPanel: DevPanelClass }) => {
                if (!devPanelInstance) {
                    devPanelInstance = new DevPanelClass(lastOptions);
                    devPanelInstance.mount();
                }
                return devPanelInstance;
            })
            .catch((error) => {
                loadPromise = null;
                throw error;
            });
    }
    return loadPromise;
}

export function getDevPanel(): DevPanel | null {
    return devPanelInstance;
}

export function initDevPanel(options: DevPanelOptions = {}): void {
    lastOptions = options;
    if (localStorage.getItem('r34_dev_mode') === 'true') {
        void ensureDevPanel(options);
        return;
    }

    const lazyDevHotkey = (event: KeyboardEvent): void => {
        if (!event.ctrlKey || !event.shiftKey) return;
        if (event.code !== 'KeyD' && String(event.key).toLowerCase() !== 'd') return;
        const target = event.target as HTMLElement | null;
        const tag = (target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
        event.preventDefault();
        document.removeEventListener('keydown', lazyDevHotkey);
        void ensureDevPanel(options).then((panel) => panel.toggle());
    };
    document.addEventListener('keydown', lazyDevHotkey);
}
