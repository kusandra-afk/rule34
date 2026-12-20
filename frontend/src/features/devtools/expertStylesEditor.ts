import { recalculateAllAdaptiveText } from '../../shared/theme/adaptiveText';
import { syncScrollbarStyles } from '../../shared/theme/themeManager';
import { defaultVariables } from './expert/expertVariableDefinitions';
import { renderExpertEditor } from './expert/expertEditorRenderer';

export interface ExpertStylesEditorOptions {
    applyAdaptiveText?: (varName: string, val: string) => void;
}

export class ExpertStylesEditor {
    applyAdaptiveText: (varName: string, val: string) => void;
    toggleBtn: HTMLElement | null;
    container: HTMLElement | null;
    variablesList: HTMLElement | null;
    initialized: boolean;
    _resizeHandler: (() => void) | null;

    constructor(options: ExpertStylesEditorOptions = {}) {
        this.applyAdaptiveText = options.applyAdaptiveText || (() => recalculateAllAdaptiveText());
        this.toggleBtn = document.getElementById('toggleExpertBtn');
        this.container = document.getElementById('expertSettingsContainer');
        this.variablesList = document.getElementById('expertVariablesList');
        this.initialized = false;
        this._resizeHandler = null;
    }

    open(): void {
        if (!this.container || !this.variablesList) return;
        this.container.style.display = 'block';
        if (this.toggleBtn) this.toggleBtn.textContent = 'Свернуть';
        if (this.variablesList.children.length === 0) {
            this.renderEditor();
        }
    }

    init(): void {
        if (!this.container || !this.variablesList) return;
        if (this.initialized) return;
        this.initialized = true;

        if (this.toggleBtn) {
            this.toggleBtn.addEventListener('click', () => {
                if (!this.container || !this.toggleBtn || !this.variablesList) return;
                const isHidden = this.container.style.display === 'none';
                this.container.style.display = isHidden ? 'block' : 'none';
                this.toggleBtn.textContent = isHidden ? 'Свернуть' : 'Развернуть';

                if (isHidden && this.variablesList.children.length === 0) {
                    this.renderEditor();
                }
            });
        }

        // Initial application of saved values
        let lastChangedVar: string | null = null;
        let lastChangedVal: string | null = null;
        Object.keys(defaultVariables).forEach((varName) => {
            const savedValue = localStorage.getItem('r34_expert_' + varName);
            if (savedValue) {
                document.documentElement.style.setProperty(varName, savedValue);
                lastChangedVar = varName;
                lastChangedVal = savedValue;
            }
        });
        if (lastChangedVar && lastChangedVal !== null) {
            this.applyAdaptiveText(lastChangedVar, lastChangedVal);
        } else {
            recalculateAllAdaptiveText();
        }
    }

    _getModifiedCount(): number {
        return Object.keys(defaultVariables).reduce((acc, varName) => {
            return acc + (localStorage.getItem('r34_expert_' + varName) ? 1 : 0);
        }, 0);
    }

    _syncVariableEffects(varName: string, activeVal: string): void {
        this.applyAdaptiveText(varName, activeVal);
        if (varName === '--scrollbar-width' || varName === '--scrollbar-thumb-color') {
            syncScrollbarStyles();
        }
    }

    renderEditor(): void {
        renderExpertEditor(this);
    }
}
