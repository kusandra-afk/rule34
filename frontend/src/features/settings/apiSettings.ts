/**
 * API Settings Handler
 */

import { setRangeGradient } from '../../shared/utils/utils';

export class ApiSettingsManager {
    private limitInput: HTMLInputElement | null;
    private limitManual: HTMLInputElement | null;
    private limitValue: HTMLElement | null;

    private timeoutInput: HTMLInputElement | null;
    private timeoutManual: HTMLInputElement | null;
    private timeoutValue: HTMLElement | null;

    private retriesInput: HTMLInputElement | null;
    private retriesManual: HTMLInputElement | null;
    private retriesValue: HTMLElement | null;

    private retryDelayInput: HTMLInputElement | null;
    private retryDelayManual: HTMLInputElement | null;
    private retryDelayValue: HTMLElement | null;

    constructor() {
        this.limitInput = document.getElementById('settingsApiLimitInput') as HTMLInputElement | null;
        this.limitManual = document.getElementById('settingsApiLimitManual') as HTMLInputElement | null;
        this.limitValue = document.getElementById('settingsApiLimitValue');

        this.timeoutInput = document.getElementById('settingsApiTimeoutInput') as HTMLInputElement | null;
        this.timeoutManual = document.getElementById('settingsApiTimeoutManual') as HTMLInputElement | null;
        this.timeoutValue = document.getElementById('settingsApiTimeoutValue');

        this.retriesInput = document.getElementById('settingsApiRetriesInput') as HTMLInputElement | null;
        this.retriesManual = document.getElementById('settingsApiRetriesManual') as HTMLInputElement | null;
        this.retriesValue = document.getElementById('settingsApiRetriesValue');

        this.retryDelayInput = document.getElementById('settingsApiRetryDelayInput') as HTMLInputElement | null;
        this.retryDelayManual = document.getElementById('settingsApiRetryDelayManual') as HTMLInputElement | null;
        this.retryDelayValue = document.getElementById('settingsApiRetryDelayValue');
    }

    init(): void {
        this.bindEvents();
    }

    bindEvents(): void {
        // API Limit
        if (this.limitInput && this.limitValue) {
            const limitInput = this.limitInput;
            const limitValue = this.limitValue;
            limitInput.addEventListener('input', () => {
                const val = limitInput.value;
                limitValue.textContent = val;
                if (this.limitManual) this.limitManual.value = val;
                localStorage.setItem('r34_api_limit', val);
                setRangeGradient(limitInput);
            });
        }

        if (this.limitManual) {
            const limitManual = this.limitManual;
            limitManual.addEventListener('input', () => {
                let val = parseInt(limitManual.value, 10);
                if (isNaN(val)) val = 40;
                if (val < 1) val = 1;
                if (val > 100) val = 100;

                if (this.limitInput) {
                    this.limitInput.value = String(val);
                    setRangeGradient(this.limitInput);
                }
                if (this.limitValue) {
                    this.limitValue.textContent = String(val);
                }
                localStorage.setItem('r34_api_limit', String(val));
            });
        }

        // API Timeout
        if (this.timeoutInput && this.timeoutValue) {
            const timeoutInput = this.timeoutInput;
            const timeoutValue = this.timeoutValue;
            timeoutInput.addEventListener('input', () => {
                const val = timeoutInput.value;
                timeoutValue.textContent = val + 'с';
                if (this.timeoutManual) this.timeoutManual.value = val;
                localStorage.setItem('r34_api_timeout', val);
                setRangeGradient(timeoutInput);
            });
        }

        if (this.timeoutManual) {
            const timeoutManual = this.timeoutManual;
            timeoutManual.addEventListener('input', () => {
                let val = parseInt(timeoutManual.value, 10);
                if (isNaN(val)) val = 15;
                if (val < 5) val = 5;
                if (val > 60) val = 60;

                if (this.timeoutInput) {
                    this.timeoutInput.value = String(val);
                    setRangeGradient(this.timeoutInput);
                }
                if (this.timeoutValue) {
                    this.timeoutValue.textContent = val + 'с';
                }
                localStorage.setItem('r34_api_timeout', String(val));
            });
        }

        // API Retries
        if (this.retriesInput && this.retriesValue) {
            const retriesInput = this.retriesInput;
            const retriesValue = this.retriesValue;
            retriesInput.addEventListener('input', () => {
                const val = retriesInput.value;
                retriesValue.textContent = val;
                if (this.retriesManual) this.retriesManual.value = val;
                localStorage.setItem('r34_api_retries', val);
                setRangeGradient(retriesInput);
            });
        }

        if (this.retriesManual) {
            const retriesManual = this.retriesManual;
            retriesManual.addEventListener('input', () => {
                let val = parseInt(retriesManual.value, 10);
                if (isNaN(val)) val = 3;
                if (val < 0) val = 0;
                if (val > 10) val = 10;

                if (this.retriesInput) {
                    this.retriesInput.value = String(val);
                    setRangeGradient(this.retriesInput);
                }
                if (this.retriesValue) {
                    this.retriesValue.textContent = String(val);
                }
                localStorage.setItem('r34_api_retries', String(val));
            });
        }

        // API Retry Delay
        if (this.retryDelayInput && this.retryDelayValue) {
            const retryDelayInput = this.retryDelayInput;
            const retryDelayValue = this.retryDelayValue;
            retryDelayInput.addEventListener('input', () => {
                const val = retryDelayInput.value;
                retryDelayValue.textContent = val + 'с';
                if (this.retryDelayManual) this.retryDelayManual.value = val;
                localStorage.setItem('r34_api_retry_delay', val);
                setRangeGradient(retryDelayInput);
            });
        }

        if (this.retryDelayManual) {
            const retryDelayManual = this.retryDelayManual;
            retryDelayManual.addEventListener('input', () => {
                let val = parseInt(retryDelayManual.value, 10);
                if (isNaN(val)) val = 2;
                if (val < 1) val = 1;
                if (val > 30) val = 30;

                if (this.retryDelayInput) {
                    this.retryDelayInput.value = String(val);
                    setRangeGradient(this.retryDelayInput);
                }
                if (this.retryDelayValue) {
                    this.retryDelayValue.textContent = val + 'с';
                }
                localStorage.setItem('r34_api_retry_delay', String(val));
            });
        }
    }
}
