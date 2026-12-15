import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_RULES, rulesFrom, type CloneRules } from '@blot/bots';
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
  { id: 'bids', rules: [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 27] },
  { id: 'support', rules: [7, 14, 15, 16, 29, 30, 40, 41, 42] },
  { id: 'contra', rules: [17, 18] },
  { id: 'ourContract', rules: [19, 20, 21, 22, 24, 25, 26, 31, 36, 37, 39] },
  { id: 'theirContract', rules: [8, 9, 28, 32, 33, 35, 38] },
  { id: 'always', rules: [23, 34] },
];

/** Пункт ничего не меняет, пока другой пункт стоит на «Да». */
export const SHADOWED_BY: Partial<Record<RuleNumber, RuleNumber>> = { 16: 15, 18: 17 };

const STORAGE_KEY = 'blot.clone.v1';

function loadRules(): CloneRules {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(saved)) return rulesFrom(saved.filter((n): n is number => typeof n === 'number'));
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
