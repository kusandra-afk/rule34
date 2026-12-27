import { useCallback, useEffect, useState } from 'react';
import type { Language } from '../types/index';
import { apiFetch } from '../services/backend';

const STORAGE_KEY = 'r34_language';

const LOGIN_EN: Record<string, string> = {
  'Вход через Rule34 API': 'Sign in with Rule34 API',
  'Введите оба поля!': 'Enter both fields!',
  'Ошибка! Неверный user_id или api_key.': 'Error! Invalid user_id or api_key.',
  'User ID должен состоять только из цифр!': 'User ID must contain digits only!',
  'Ошибка! Неверный user_id или api_key. Проверьте данные и повторите попытку.':
    'Invalid user_id or api_key. Check your details and try again.',
  'Сервер долго не отвечает. Проверьте сеть и попробуйте еще раз.':
    'Server took too long to respond. Check your network and try again.',
  'Ошибка сети или сервера. Попробуйте еще раз.': 'Network or server error. Please try again.',
  'Язык интерфейса': 'Interface language',
  'Для доступа к медиатеке требуется авторизация с вашими параметрами User ID и API Key.':
    'Sign in with your User ID and API Key to access the library.',
  'Где найти ключи?': 'Where do I find the keys?',
  'Откройте': 'Open',
  'настройки аккаунта Rule34.xxx': 'Rule34.xxx account settings',
  '(требуется вход).': '(sign-in required).',
  'Чтобы в этом разделе появился api_key, поставьте галочку Generate New Key и нажмите Save.':
    'To generate an api_key in that section, check Generate New Key and click Save.',
  'Скопируйте ваш числовой user_id и api_key из блока API Access Credentials.':
    'Copy your numeric user_id and api_key from the API Access Credentials section.',
  'Например: 1234567': 'e.g. 1234567',
  'Например: a1b2c3d4...': 'e.g. a1b2c3d4...',
  'Показать/скрыть': 'Show/hide',
  'Показать или скрыть API Key': 'Show or hide API Key',
  'Войти в систему': 'Sign in',
};

function isLanguage(value: unknown): value is Language {
  return value === 'ru' || value === 'en';
}

function getInitialLoginLang(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // Private mode / unavailable storage
  }
  return 'en';
}

export function useLoginI18n() {
  const [language, setLanguageState] = useState<Language>(() => getInitialLoginLang());

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    let hasStored = false;
    try {
      hasStored = isLanguage(localStorage.getItem(STORAGE_KEY));
    } catch {
      hasStored = false;
    }
    if (hasStored) return;

    void apiFetch('/api/app-language')
      .then(async (resp) => {
        if (!resp.ok) return null;
        const data = (await resp.json()) as { lang?: unknown };
        return isLanguage(data.lang) ? data.lang : null;
      })
      .then((serverLang) => {
        if (cancelled || !serverLang) return;
        try {
          localStorage.setItem(STORAGE_KEY, serverLang);
        } catch {
          // Ignore storage failure
        }
        setLanguageState(serverLang);
      })
      .catch(() => {
        // Offline / server unavailable
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setLanguage = useCallback(async (nextLang: Language) => {
    setLanguageState(nextLang);
    try {
      localStorage.setItem(STORAGE_KEY, nextLang);
    } catch {
      // Ignore storage failure
    }
    try {
      await apiFetch('/api/app-language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: nextLang }),
      });
    } catch {
      // Choice stays in localStorage
    }
  }, []);

  const t = useCallback(
    (key: string): string => (language === 'en' ? LOGIN_EN[key] || key : key),
    [language]
  );

  return { language, setLanguage, t };
}
