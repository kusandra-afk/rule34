import { DevPanel } from '../components/devPanel.js?v=1.8.6';

let devPanelInstance = null;

export function ensureDevPanel(options = {}) {
    if (!devPanelInstance) {
        devPanelInstance = new DevPanel(options);
        devPanelInstance.mount();
    }
    return devPanelInstance;
}

export function getDevPanel() {
    return devPanelInstance;
}

export function initDevPanel(options = {}) {
    if (localStorage.getItem('r34_dev_mode') === 'true') {
        ensureDevPanel(options);
        return;
    }

    const lazyDevHotkey = event => {
        if (!event.ctrlKey || !event.shiftKey) return;
        if (event.code !== 'KeyD' && String(event.key).toLowerCase() !== 'd') return;
        const tag = (event.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
        event.preventDefault();
        document.removeEventListener('keydown', lazyDevHotkey);
        ensureDevPanel(options).toggle();
    };
    document.addEventListener('keydown', lazyDevHotkey);
}
