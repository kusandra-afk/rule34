/**
 * Tutorial / Onboarding Modal controller
 */
import { openManagedModal, closeManagedModal } from './modalManager';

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
            focusContainer:
                tutorialModal.querySelector<HTMLElement>('.settings-modal-card') || tutorialModal,
            onClose: closeTutorial,
            initialFocus: tutorialCloseBtn || tutorialGotItBtn,
        });
    }

    openTutorialBtn?.addEventListener('click', showTutorial);
    tutorialGotItBtn?.addEventListener('click', closeTutorial);
    tutorialCloseBtn?.addEventListener('click', closeTutorial);

    const onBackdropClick = (e: MouseEvent) => {
        if (e.target === tutorialModal) {
            closeTutorial();
        }
    };
    tutorialModal?.addEventListener('click', onBackdropClick);

    let timer: ReturnType<typeof setTimeout> | null = null;
    if (localStorage.getItem('r34_onboarding_shown') !== 'true') {
        timer = setTimeout(() => {
            showTutorial();
        }, 500);
    }

    return {
        showTutorial,
        closeTutorial,
        destroy() {
            if (timer) clearTimeout(timer);
            openTutorialBtn?.removeEventListener('click', showTutorial);
            tutorialGotItBtn?.removeEventListener('click', closeTutorial);
            tutorialCloseBtn?.removeEventListener('click', closeTutorial);
            tutorialModal?.removeEventListener('click', onBackdropClick);
        },
    };
}
