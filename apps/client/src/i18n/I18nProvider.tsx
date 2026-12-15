import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LOCALES, detectLocale, type Locale, type Messages } from './locales';

const STORAGE_KEY = 'blot.locale';

export interface I18n {
  locale: Locale;
  /** Строки выбранного языка. */
  m: Messages;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18n | null>(null);

function loadLocale(): Locale {
  return detectLocale(localStorage.getItem(STORAGE_KEY), navigator.languages);
}

/**
 * Язык интерфейса. Выбор игрока запоминается на устройстве; пока он ничего не выбрал,
 * язык следует за настройками телефона. Смена языка не прерывает партию.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(loadLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18n>(() => ({ locale, m: LOCALES[locale], setLocale }), [locale, setLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = value.m.app.title;
  }, [locale, value.m]);

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('useI18n вызван вне I18nProvider');
  return i18n;
}
