import { applyAdaptiveText } from '../theme/themeManager.js?v=2.0.1';

let editor;
let loadPromise;

export function getExpertStylesEditor() {
    return editor;
}

export async function ensureExpertStylesEditor(openIfNotOpen = false) {
    if (!editor && !loadPromise) {
        loadPromise = import('../components/expertStylesEditor.js?v=2.0.2')
            .then(({ ExpertStylesEditor }) => {
                if (!editor) {
                    editor = new ExpertStylesEditor({
                        applyAdaptiveText: (varName, val) => applyAdaptiveText(varName, val)
                    });
                    editor.init();
                }
                return editor;
            })
            .catch(error => {
                loadPromise = null;
                throw error;
            });
    }

    const currentEditor = editor || await loadPromise;
    if (openIfNotOpen && currentEditor) {
        if (typeof currentEditor.open === 'function') {
            currentEditor.open();
        } else if (currentEditor.container) {
            currentEditor.container.style.display = 'block';
            if (currentEditor.toggleBtn) currentEditor.toggleBtn.textContent = 'Свернуть';
            if (currentEditor.variablesList && currentEditor.variablesList.children.length === 0) {
                currentEditor.renderEditor();
            }
        }
    }
    return currentEditor;
}
