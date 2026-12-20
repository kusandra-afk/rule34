export function ConfirmModalView() {
  return (
    <div
      id="confirm-modal"
      className="confirm-modal"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-message"
    >
      <div className="confirm-modal-card">
        <div className="confirm-modal-content">
          <div className="confirm-modal-icon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <h3 className="confirm-modal-title" id="confirm-modal-title">
            Подтверждение
          </h3>
          <p className="confirm-modal-message" id="confirm-modal-message">
            Вы уверены, что хотите выполнить это действие?
          </p>
        </div>
        <button
          type="button"
          className="confirm-modal-details-toggle"
          id="confirm-modal-details-toggle"
          aria-expanded="false"
          hidden
        >
          Подробнее об обновлении
        </button>
        <div className="confirm-modal-details" id="confirm-modal-details" hidden />
        <div className="confirm-modal-actions">
          <button
            type="button"
            className="r34-btn-secondary confirm-modal-cancel"
            id="confirm-modal-cancel"
          >
            Отмена
          </button>
          <button
            type="button"
            className="r34-btn-danger confirm-modal-confirm"
            id="confirm-modal-confirm"
          >
            Подтвердить
          </button>
        </div>
      </div>
    </div>
  );
}
