import React, { useEffect, useState } from 'react';
import { useLoginI18n } from '../shared/i18n/loginI18n';
import type { Language, LoginResponse } from '../shared/types/index';
import { IS_WEB } from '../shared/runtime';
import { setWebCredentials } from '../shared/services/webCreds';
import { apiFetch } from '../shared/services/backend';

/**
 * 1:1 React + TypeScript port of R34/login.html + R34/static/js/login.js.
 * Keeps identical DOM structure, CSS classes, IDs, API contract, and i18n behavior.
 */
export function LoginPage() {
  const { language, setLanguage, t } = useLoginI18n();
  const [userId, setUserId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = t('Вход через Rule34 API');
  });

  const handleLangClick = async (nextLang: Language) => {
    if (nextLang === language) return;
    await setLanguage(nextLang);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const trimmedUserId = userId.trim();
    const trimmedApiKey = apiKey.trim();

    if (!trimmedUserId || !trimmedApiKey) {
      setError(t('Введите оба поля!'));
      return;
    }

    if (IS_WEB && !/^\d+$/.test(trimmedUserId)) {
      setError(t('User ID должен состоять только из цифр!'));
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      if (IS_WEB) {
        const params = new URLSearchParams({
          page: 'dapi',
          s: 'post',
          q: 'index',
          json: '1',
          limit: '1',
          user_id: trimmedUserId,
          api_key: trimmedApiKey,
        });
        const resp = await fetch(`https://api.rule34.xxx/index.php?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        const text = await resp.text();
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        const errorObject =
          parsed !== null &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          Object.prototype.hasOwnProperty.call(parsed, 'error');
        if (
          !resp.ok ||
          text.includes('Missing authentication') ||
          errorObject ||
          !Array.isArray(parsed)
        ) {
          setError(t('Ошибка! Неверный user_id или api_key. Проверьте данные и повторите попытку.'));
          return;
        }
        setWebCredentials({ user_id: trimmedUserId, api_key: trimmedApiKey });
        window.location.href = './';
      } else {
        const resp = await apiFetch('/api_key_login_ajax', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: trimmedUserId, api_key: trimmedApiKey }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as LoginResponse;
        if (data.ok) {
          window.location.href = '/';
        } else {
          setError(data.error || t('Ошибка! Неверный user_id или api_key.'));
        }
      }
    } catch (err) {
      console.error('Login request error:', err);
      setError(
        err instanceof Error && err.name === 'AbortError'
          ? t('Сервер долго не отвечает. Проверьте сеть и попробуйте еще раз.')
          : t('Ошибка сети или сервера. Попробуйте еще раз.')
      );
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="login-bg" />

      <div className="login-card cookie-instruction">
        <div className="login-hero">
          <div className="login-lock-badge">
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h1>{t('Вход через Rule34 API')}</h1>
          <div
            className="login-lang-switch"
            id="loginLangSwitch"
            role="group"
            aria-label={t('Язык интерфейса')}
          >
            <button
              type="button"
              className={`login-lang-btn${language === 'ru' ? ' active' : ''}`}
              data-lang="ru"
              aria-pressed={language === 'ru'}
              onClick={() => void handleLangClick('ru')}
            >
              Русский
            </button>
            <button
              type="button"
              className={`login-lang-btn${language === 'en' ? ' active' : ''}`}
              data-lang="en"
              aria-pressed={language === 'en'}
              onClick={() => void handleLangClick('en')}
            >
              English
            </button>
          </div>
        </div>

        <div className="login-content">
          <p className="login-lead">
            {t(
              'Для доступа к медиатеке требуется авторизация с вашими параметрами User ID и API Key.'
            )}
          </p>

          <div className="login-help-box">
            <b>{t('Где найти ключи?')}</b>
            <ol>
              <li>
                {t('Откройте')}{' '}
                <a
                  href="https://rule34.xxx/index.php?page=account&s=options"
                  target="_blank"
                  rel="noopener"
                >
                  {t('настройки аккаунта Rule34.xxx')}
                </a>{' '}
                {t('(требуется вход).')}
                <br />
                <span className="login-help-note">
                  {t(
                    'Чтобы в этом разделе появился api_key, поставьте галочку Generate New Key и нажмите Save.'
                  )}
                </span>
              </li>
              <li>
                {t(
                  'Скопируйте ваш числовой user_id и api_key из блока API Access Credentials.'
                )}
              </li>
            </ol>
          </div>

          <form id="api-login-form" onSubmit={(e) => void handleSubmit(e)}>
            <div className="login-input-group">
              <label htmlFor="user_id">User ID</label>
              <input
                id="user_id"
                name="user_id"
                className="login-input"
                type="text"
                placeholder={t('Например: 1234567')}
                autoComplete="username"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                required
              />
            </div>

            <div className="login-input-group">
              <label htmlFor="api_key">API Key</label>
              <div className="login-password-wrap">
                <input
                  id="api_key"
                  name="api_key"
                  className="login-input login-input--password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t('Например: a1b2c3d4...')}
                  autoComplete="current-password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  required
                />
                <button
                  id="toggleApiKey"
                  type="button"
                  className="password-toggle"
                  title={t('Показать/скрыть')}
                  aria-label={t('Показать или скрыть API Key')}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="login-submit-btn"
              disabled={submitting}
              style={submitting ? { opacity: 0.6 } : undefined}
            >
              {t('Войти в систему')}
            </button>

            <div id="login-error">{error}</div>
          </form>
        </div>
      </div>
    </>
  );
}
