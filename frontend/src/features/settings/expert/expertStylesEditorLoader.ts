import { applyAdaptiveText } from '../../../shared/theme/themeManager';
import type { ExpertStylesEditor } from './expertStylesEditor';

let editor: ExpertStylesEditor | undefined;
let loadPromise: Promise<ExpertStylesEditor> | null = null;

export function getExpertStylesEditor(): ExpertStylesEditor | undefined {
    return editor;
}

export async function ensureExpertStylesEditor(openIfNotOpen = false): Promise<ExpertStylesEditor | undefined> {
    if (!editor && !loadPromise) {
        loadPromise = import('./expertStylesEditor')
            .then(({ ExpertStylesEditor: EditorClass }) => {
                if (!editor) {
                    editor = new EditorClass({
                        applyAdaptiveText: (varName: string, val: string) => applyAdaptiveText(varName, val)
                    });
                    editor.init();
                }
                return editor;
            })
            .catch((error) => {
                loadPromise = null;
                throw error;
            });
    }

    const currentEditor = editor || (loadPromise ? await loadPromise : undefined);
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
