import { en } from './en';
import { hy } from './hy';
import { ru } from './ru';

/** Строки одного языка. Образец — русский словарь, остальные повторяют его ключи. */
export type Messages = typeof ru;

/**
 * Все языки игры, по коду ISO 639-1, в порядке показа в меню. Чтобы добавить язык,
 * положите рядом с ru.ts файл вида `export const fr: Messages = { … }` и допишите его сюда.
 */
export const LOCALES = { ru, en, hy } satisfies Record<string, Messages>;

export type Locale = keyof typeof LOCALES;

export const LOCALE_CODES = Object.keys(LOCALES) as Locale[];

export const DEFAULT_LOCALE: Locale = 'ru';

export function isLocale(code: string): code is Locale {
  return Object.hasOwn(LOCALES, code);
}

/** Язык, выбранный игроком, иначе первый подходящий язык устройства, иначе русский. */
export function detectLocale(saved: string | null, preferred: readonly string[]): Locale {
  if (saved !== null && isLocale(saved)) return saved;
  for (const tag of preferred) {
    const base = tag.split('-')[0].toLowerCase();
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}
