export function WhatsNewModalView() {
  return (
    <div
      id="whats-new-modal"
      className="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsNewModalTitle"
    >
      <div className="settings-modal-card tutorial-modal-card">
        <div className="settings-modal-header">
          <div className="tutorial-header-title">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
              <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
            </svg>
            <h2 id="whatsNewModalTitle">Что нового</h2>
          </div>
          <button
            id="whatsNewCloseBtn"
            type="button"
            className="settings-close-btn"
            title="Закрыть"
            aria-label="Закрыть"
          >
            &times;
          </button>
        </div>

        <div id="whatsNewContent" className="settings-modal-body tutorial-modal-body" />

        <div className="tutorial-modal-footer">
          <button
            id="whatsNewGotItBtn"
            type="button"
            className="r34-btn-primary tutorial-ack-btn"
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
