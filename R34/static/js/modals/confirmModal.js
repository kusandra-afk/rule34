/**
 * Reusable Promise-based confirmation modal
 */
import { openManagedModal, closeManagedModal } from './modalManager.js';

export function showConfirmModal(title, message, options = {}) {
    return new Promise((resolve) => {
        const modal = document.getElementById('confirm-modal');
        if (!modal) {
            resolve(window.confirm(`${title}\n\n${message}`));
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

        // Необязательный раскрывающийся блок с подробностями (например,
        // описанием патча из релиза на GitHub).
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
        const finish = (result) => {
            if (settled) return;
            settled = true;
            modal.classList.remove('open');
            if (cancelBtn) cancelBtn.removeEventListener('click', onCancel);
            if (confirmBtn) confirmBtn.removeEventListener('click', onConfirm);
            if (detailsToggle) detailsToggle.removeEventListener('click', onToggleDetails);
            modal.removeEventListener('click', onBackdropClick);
            closeManagedModal(modal);
            resolve(result);
        };

        const onCancel = () => finish(false);
        const onConfirm = () => finish(true);
        const onBackdropClick = (e) => {
            if (e.target === modal) finish(false);
        };

        if (cancelBtn) cancelBtn.addEventListener('click', onCancel);
        if (confirmBtn) confirmBtn.addEventListener('click', onConfirm);
        if (detailsToggle && hasDetails) detailsToggle.addEventListener('click', onToggleDetails);
        modal.addEventListener('click', onBackdropClick);

        openManagedModal({
            element: modal,
            focusContainer: modal.querySelector('.confirm-modal-card') || modal,
            onClose: () => finish(false),
            initialFocus: () => (!options.hideCancel && cancelBtn) ? cancelBtn : confirmBtn
        });
    });
}
