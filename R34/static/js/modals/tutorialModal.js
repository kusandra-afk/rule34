/**
 * Tutorial / Onboarding Modal controller
 */
import { openManagedModal, closeManagedModal, syncModalScrollLock } from './modalManager.js';

export function checkAndRemoveModalOpenClass() {
    syncModalScrollLock();
}

export function initTutorialModal() {
    const tutorialModal = document.getElementById('tutorial-modal');
    const openTutorialBtn = document.getElementById('openTutorialBtn');
    const tutorialGotItBtn = document.getElementById('tutorialGotItBtn');
    const tutorialCloseBtn = document.getElementById('tutorialCloseBtn');

    function closeTutorial() {
        if (!tutorialModal || !tutorialModal.classList.contains('open')) return;
        tutorialModal.classList.remove('open');
        localStorage.setItem('r34_onboarding_shown', 'true');
        closeManagedModal(tutorialModal);
    }

    function showTutorial() {
        if (!tutorialModal) return;
        tutorialModal.classList.add('open');
        openManagedModal({
            element: tutorialModal,
            focusContainer: tutorialModal.querySelector('.settings-modal-card') || tutorialModal,
            onClose: closeTutorial,
            initialFocus: tutorialCloseBtn || tutorialGotItBtn
        });
    }

    if (openTutorialBtn) openTutorialBtn.addEventListener('click', showTutorial);
    if (tutorialGotItBtn) tutorialGotItBtn.addEventListener('click', closeTutorial);
    if (tutorialCloseBtn) tutorialCloseBtn.addEventListener('click', closeTutorial);

    if (tutorialModal) {
        tutorialModal.addEventListener('click', (e) => {
            if (e.target === tutorialModal) {
                closeTutorial();
            }
        });
    }

    // Auto-show on first visit
    if (localStorage.getItem('r34_onboarding_shown') !== 'true') {
        setTimeout(() => {
            showTutorial();
        }, 500);
    }

    return { showTutorial, closeTutorial };
}

