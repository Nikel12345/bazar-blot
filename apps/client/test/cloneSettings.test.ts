import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_RULES } from '@blot/bots';
import { loadRules } from '../src/game/cloneSettings';

function withStorage(saved: Record<string, number[]>) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (key in saved ? JSON.stringify(saved[key]) : null),
  });
  return [...loadRules()].sort((a, b) => a - b);
}

const newRules = [...DEFAULT_RULES].filter((n) => n >= 43);

afterEach(() => vi.unstubAllGlobals());

it('без сохранённой настройки — по умолчанию', () => {
  expect(withStorage({})).toEqual([...DEFAULT_RULES]);
});

it('из прежних настроек берутся только старые пункты, новые включены', () => {
  expect(withStorage({ 'blot.clone.v2': [1, 5, 44, 55], 'blot.clone.v1': [2] })).toEqual([1, 5, ...newRules]);
  expect(withStorage({ 'blot.clone.v1': [2] })).toEqual([2, ...newRules]);
});

it('сохранённое в новом виде берётся как есть', () => {
  expect(withStorage({ 'blot.clone.v3': [1, 50], 'blot.clone.v2': [2] })).toEqual([1, 50]);
});
