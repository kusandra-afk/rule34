import { recalculateAllAdaptiveText } from '../theme/adaptiveText.js';
import { syncScrollbarStyles } from '../theme/themeManager.js?v=2.0.1';
import { defaultVariables } from './expert/expertVariableDefinitions.js';
import { renderExpertEditor } from './expert/expertEditorRenderer.js';

export class ExpertStylesEditor {
    constructor(options = {}) {
        this.applyAdaptiveText = options.applyAdaptiveText || (() => recalculateAllAdaptiveText());
        this.toggleBtn = document.getElementById('toggleExpertBtn');
        this.container = document.getElementById('expertSettingsContainer');
        this.variablesList = document.getElementById('expertVariablesList');
        this.initialized = false;
        this._resizeHandler = null;
    }

    open() {
        if (!this.container || !this.variablesList) return;
        this.container.style.display = 'block';
        if (this.toggleBtn) this.toggleBtn.textContent = 'Свернуть';
        if (this.variablesList.children.length === 0) {
            this.renderEditor();
        }
    }

    init() {
        if (!this.container || !this.variablesList) return;
        if (this.initialized) return;
        this.initialized = true;

        if (this.toggleBtn) {
            this.toggleBtn.addEventListener('click', () => {
                const isHidden = this.container.style.display === 'none';
                this.container.style.display = isHidden ? 'block' : 'none';
                this.toggleBtn.textContent = isHidden ? 'Свернуть' : 'Развернуть';

                if (isHidden && this.variablesList.children.length === 0) {
                    this.renderEditor();
                }
            });
        }

        // Initial application of saved values
        let lastChangedVar = null;
        let lastChangedVal = null;
        Object.keys(defaultVariables).forEach(varName => {
            const savedValue = localStorage.getItem('r34_expert_' + varName);
            if (savedValue) {
                document.documentElement.style.setProperty(varName, savedValue);
                lastChangedVar = varName;
                lastChangedVal = savedValue;
            }
        });
        if (lastChangedVar) {
            this.applyAdaptiveText(lastChangedVar, lastChangedVal);
        } else {
            recalculateAllAdaptiveText();
        }
    }

    _getModifiedCount() {
        return Object.keys(defaultVariables).reduce((acc, varName) => {
            return acc + (localStorage.getItem('r34_expert_' + varName) ? 1 : 0);
        }, 0);
    }

    _syncVariableEffects(varName, activeVal) {
        this.applyAdaptiveText(varName, activeVal);
        if (varName === '--scrollbar-width' || varName === '--scrollbar-thumb-color') {
            syncScrollbarStyles();
        }
    }

    renderEditor() {
        renderExpertEditor(this);
    }
}
