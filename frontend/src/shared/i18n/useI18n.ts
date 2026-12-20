import { useEffect, useState } from 'react';
import type { Language } from '../types/index';
import {
  getDictionaryVersion,
  getLanguage,
  initI18n,
  setLanguage as setAppLanguage,
  t,
} from './i18n';

export function useI18n() {
  const [state, setState] = useState<{ lang: Language; rev: number }>(() => ({
    lang: getLanguage(),
    rev: getDictionaryVersion(),
  }));

  useEffect(() => {
    const sync = (nextLang?: Language) => {
      const resolvedLang = nextLang || getLanguage();
      const resolvedRev = getDictionaryVersion();
      setState((prev) =>
        prev.lang === resolvedLang && prev.rev === resolvedRev
          ? prev
          : { lang: resolvedLang, rev: resolvedRev }
      );
    };

    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ lang?: Language }>).detail;
      sync(detail?.lang);
    };

    document.addEventListener('r34:language-changed', onChange);
    void initI18n().then((lang) => sync(lang));

    return () => {
      document.removeEventListener('r34:language-changed', onChange);
    };
  }, []);

  return {
    language: state.lang,
    setLanguage: setAppLanguage,
    t,
  };
}
