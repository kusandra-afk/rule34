/**
 * Reusable Promise-based confirmation modal
 */
import { openManagedModal, closeManagedModal } from './modalManager';
import { t } from '../shared/i18n/i18n';

export interface ConfirmModalOptions {
    hideCancel?: boolean;
    confirmLabel?: string;
    details?: string;
    detailsLabel?: string;
}

export function showConfirmModal(
    title: string,
    message: string,
    options: ConfirmModalOptions = {},
): Promise<boolean> {
    return new Promise((resolve) => {
        const modal = document.getElementById('confirm-modal');
        if (!modal) {
            console.warn('[confirmModal] #confirm-modal missing:', t(title));
            resolve(false);
            return;
        }

        const titleEl = document.getElementById('confirm-modal-title');
        const messageEl = document.getElementById('confirm-modal-message');
        const cancelBtn = document.getElementById('confirm-modal-cancel');
        const confirmBtn = document.getElementById('confirm-modal-confirm');
        const detailsToggle = document.getElementById('confirm-modal-details-toggle');
        const detailsEl = document.getElementById('confirm-modal-details');

        if (titleEl) titleEl.textContent = title;
        if (messageEl) messageEl.textContent = message;
        if (cancelBtn) cancelBtn.style.display = options.hideCancel ? 'none' : '';
        if (confirmBtn) confirmBtn.textContent = options.confirmLabel || 'Подтвердить';

        const detailsText = typeof options.details === 'string' ? options.details.trim() : '';
        const hasDetails = detailsText.length > 0;
        if (detailsToggle) {
            detailsToggle.hidden = !hasDetails;
            detailsToggle.textContent = options.detailsLabel || 'Подробнее';
            detailsToggle.setAttribute('aria-expanded', 'false');
        }
        if (detailsEl) {
            detailsEl.hidden = true;
            detailsEl.textContent = hasDetails ? detailsText : '';
        }

        const onToggleDetails = () => {
            if (!detailsEl || !detailsToggle) return;
            const open = detailsEl.hidden;
            detailsEl.hidden = !open;
            detailsToggle.setAttribute('aria-expanded', String(open));
        };

        modal.classList.add('open');

        let settled = false;
        const finish = (result: boolean) => {
            if (settled) return;
            settled = true;
            modal.classList.remove('open');
            cancelBtn?.removeEventListener('click', onCancel);
            confirmBtn?.removeEventListener('click', onConfirm);
            detailsToggle?.removeEventListener('click', onToggleDetails);
            modal.removeEventListener('click', onBackdropClick);
            closeManagedModal(modal);
            resolve(result);
        };

        const onCancel = () => finish(false);
        const onConfirm = () => finish(true);
        const onBackdropClick = (e: MouseEvent) => {
            if (e.target === modal) finish(false);
        };

        cancelBtn?.addEventListener('click', onCancel);
        confirmBtn?.addEventListener('click', onConfirm);
        if (detailsToggle && hasDetails) {
            detailsToggle.addEventListener('click', onToggleDetails);
        }
        modal.addEventListener('click', onBackdropClick);

        openManagedModal({
            element: modal,
            focusContainer: modal.querySelector<HTMLElement>('.confirm-modal-card') || modal,
            onClose: () => finish(false),
            initialFocus: () => (!options.hideCancel && cancelBtn ? cancelBtn : confirmBtn),
        });
    });
}
