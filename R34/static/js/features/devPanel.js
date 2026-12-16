import { appRefs } from '../state/refs.js';
import { DevPanel } from '../components/devPanel.js?v=1.8.3';

export function initDevPanel() {
    const ensureDevPanel = () => {
        if (!appRefs.devPanel) {
            appRefs.devPanel = new DevPanel();
            appRefs.devPanel.mount();
        }
        return appRefs.devPanel;
    };

    appRefs.ensureDevPanel = ensureDevPanel;
    if (localStorage.getItem('r34_dev_mode') === 'true') {
        ensureDevPanel();
        return;
    }

    const lazyDevHotkey = event => {
        if (!event.ctrlKey || !event.shiftKey) return;
        if (event.code !== 'KeyD' && String(event.key).toLowerCase() !== 'd') return;
        const tag = (event.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
        event.preventDefault();
        document.removeEventListener('keydown', lazyDevHotkey);
        ensureDevPanel().toggle();
    };
    document.addEventListener('keydown', lazyDevHotkey);
}
