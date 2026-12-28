import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_RULES, FIRST_NEW_RULE, OVERRIDDEN_BY, rulesFrom, type CloneRules } from '@blot/bots';
import type { Messages } from '../i18n/locales';

/** Номер пункта клона. Тексты пунктов и названия групп — в словаре (clone.rules, clone.groups). */
export type RuleNumber = keyof Messages['clone']['rules'];
export type RuleGroupId = keyof Messages['clone']['groups'];

export interface RuleGroup {
  id: RuleGroupId;
  rules: RuleNumber[];
}

/** Пункты по группам, как в правилах и на экране настройки. */
export const RULE_GROUPS: RuleGroup[] = [
  { id: 'bids', rules: [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 27, 43, 44, 45, 50, 51, 52, 53] },
  { id: 'support', rules: [7, 14, 15, 16, 29, 30, 40, 41, 42, 46, 47, 48, 49] },
  { id: 'contra', rules: [17, 18, 54] },
  { id: 'ourContract', rules: [19, 20, 21, 22, 24, 25, 26, 31, 36, 37, 39, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64] },
  { id: 'theirContract', rules: [8, 9, 28, 32, 33, 35, 38, 65, 66, 67] },
  { id: 'always', rules: [23, 34] },
];

/** Включённый пункт, из-за которого этот ничего не меняет; undefined — пункт действует. */
export function shadowedBy(rules: CloneRules, n: number): number | undefined {
  return OVERRIDDEN_BY[n]?.find((other) => rules.has(other));
}

const STORAGE_KEY = 'blot.clone.v3';
/** Прежние настройки. В v2 на сайте новые пункты (с 43-го) были под другими номерами, в v1 их не было. */
const OLD_STORAGE_KEYS = ['blot.clone.v2', 'blot.clone.v1'];

function savedNumbers(key: string): number[] | null {
  const raw = localStorage.getItem(key);
  const saved: unknown = raw ? JSON.parse(raw) : null;
  return Array.isArray(saved) ? saved.filter((n): n is number => typeof n === 'number') : null;
}

export function loadRules(): CloneRules {
  try {
    const saved = savedNumbers(STORAGE_KEY);
    if (saved) return rulesFrom(saved);
    // Выбор по старым пунктам сохраняем, новые включены.
    const old = OLD_STORAGE_KEYS.map(savedNumbers).find((numbers) => numbers !== null);
    if (old) {
      return rulesFrom([
        ...old.filter((n) => n < FIRST_NEW_RULE),
        ...[...DEFAULT_RULES].filter((n) => n >= FIRST_NEW_RULE),
      ]);
    }
  } catch {
    // повреждённые настройки — берём по умолчанию
  }
  return DEFAULT_RULES;
}

export function sameRules(a: CloneRules, b: CloneRules): boolean {
  return a.size === b.size && [...a].every((n) => b.has(n));
}

export interface CloneSettings {
  rules: CloneRules;
  setRule: (n: number, on: boolean) => void;
  reset: () => void;
}

/** Настройки клона: хранятся на устройстве и действуют сразу, даже посреди раздачи. */
export function useCloneSettings(): CloneSettings {
  const [rules, setRules] = useState<CloneRules>(loadRules);
  const initial = useRef(rules);

  // Сохраняем только после того, как игрок что-то поменял.
  useEffect(() => {
    if (rules === initial.current) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...rules].sort((a, b) => a - b)));
  }, [rules]);

  const setRule = useCallback((n: number, on: boolean) => {
    setRules((current) => {
      const next = new Set(current);
      if (on) next.add(n);
      else next.delete(n);
      return next;
    });
  }, []);

  const reset = useCallback(() => setRules(DEFAULT_RULES), []);

  return { rules, setRule, reset };
}
