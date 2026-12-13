// ============================================================
// RIPPLE EFFECT — Material Design стиль клика
// Добавляет волновой эффект при нажатии на кнопки и карточки
// ============================================================

const RIPPLE_SELECTOR = [
  '.r34-btn-primary',
  '.r34-btn-secondary',
  '.r34-btn-danger',
  '.app-mode-btn',
  '.settings-tab-btn',
  '.duration-preset-btn',
  '.r34-search-arrow-btn',
  '.r34-tag-mode-btn'
].join(', ');

class RippleEffect {
  static _bound = false;

  static init() {
    document.querySelectorAll(RIPPLE_SELECTOR).forEach(el => {
      el.classList.add('ripple-container');
    });

    if (this._bound) return;
    this._bound = true;

    document.addEventListener('click', (e) => {
      const target = e.target?.closest?.(RIPPLE_SELECTOR);
      if (!target) return;
      if (!target.classList.contains('ripple-container')) {
        target.classList.add('ripple-container');
      }
      RippleEffect.createRipple(e, target);
    });
  }

  static createRipple(event, element) {
    if (
      document.body.classList.contains('r34-low-power-mode') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    ) {
      return;
    }

    const rect = element.getBoundingClientRect();

    // Удаляем старые ripple эффекты уже после чтения геометрии, чтобы не вызвать reflow
    const oldRipples = element.querySelectorAll('.ripple-effect');
    oldRipples.forEach(r => r.remove());

    const ripple = document.createElement('span');
    ripple.classList.add('ripple-effect');

    const size = Math.max(rect.width, rect.height) * 2;
    const x = (event.clientX || rect.left + rect.width / 2) - rect.left - size / 2;
    const y = (event.clientY || rect.top + rect.height / 2) - rect.top - size / 2;

    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;

    element.appendChild(ripple);

    const cleanup = () => {
      if (ripple.parentNode) ripple.remove();
    };
    ripple.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 700);
  }
}

// ============================================================
// INIT — Запуск всех эффектов
// ============================================================

export function initEffects() {
  RippleEffect.init();
}
