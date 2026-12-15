import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RULE_COUNT } from '@blot/bots';
import { RULE_GROUPS } from '../src/game/cloneSettings';
import { format, formatNodes, placeholders } from '../src/i18n/format';
import { DEFAULT_LOCALE, LOCALES, LOCALE_CODES, detectLocale } from '../src/i18n/locales';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

/** Все строки словаря с путями: «clone.rules.15.text». */
function leaves(node: unknown, path = ''): Array<[string, string]> {
  if (typeof node === 'string') return [[path, node]];
  return Object.entries(node as object).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key));
}

describe('словари', () => {
  const base = new Map(leaves(LOCALES[DEFAULT_LOCALE]));

  it.each(LOCALE_CODES)('%s: те же ключи и подстановки, что в русском, пустых строк нет', (code) => {
    const strings = leaves(LOCALES[code]);
    expect(strings.map(([path]) => path).sort()).toEqual([...base.keys()].sort());
    for (const [path, text] of strings) {
      expect(text.trim(), path).not.toBe('');
      expect(placeholders(text), path).toEqual(placeholders(base.get(path)!));
    }
  });

  it('каждый пункт клона есть в словаре и ровно в одной группе', () => {
    const listed = RULE_GROUPS.flatMap((group) => group.rules).sort((a, b) => a - b);
    const all = Array.from({ length: RULE_COUNT }, (_, i) => i + 1);
    expect(listed).toEqual(all);
    expect(Object.keys(LOCALES[DEFAULT_LOCALE].clone.rules).map(Number)).toEqual(all);
  });

  it('язык: выбор игрока, иначе язык устройства, иначе русский', () => {
    expect(detectLocale('hy', ['en-US'])).toBe('hy');
    expect(detectLocale(null, ['hy-AM', 'ru'])).toBe('hy');
    expect(detectLocale('xx', ['de-DE', 'en-GB'])).toBe('en');
    expect(detectLocale(null, ['zz-ZZ'])).toBe(DEFAULT_LOCALE);
  });
});

describe('подстановки', () => {
  it('format вставляет значения, а неизвестную подстановку оставляет на виду', () => {
    expect(format('Взятки {we}:{they}', { we: 3, they: 5 })).toBe('Взятки 3:5');
    expect(format('{a} и {b}', { a: 1 })).toBe('1 и {b}');
  });

  it('formatNodes вставляет элементы в любом порядке слов', () => {
    const nodes = formatNodes('Заказ {bid} — {team}', { bid: createElement('b', null, '8 ♠'), team: 'Мы' });
    expect(renderToStaticMarkup(createElement('p', null, ...nodes))).toBe('<p>Заказ <b>8 ♠</b> — Мы</p>');
  });

  it('placeholders перечисляет подстановки строки', () => {
    expect(placeholders('{seat}: {bid} {bid}')).toEqual(['bid', 'bid', 'seat']);
  });
});

/** Код без комментариев и без сообщений для разработчика (console.*, throw). */
function visibleCode(source: string): string[] {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .split('\n')
    .filter((line) => !/\bconsole\.\w+\(|\bthrow new \w*Error\(/.test(line));
}

it('весь текст интерфейса — в словарях: в коде вне i18n/locales нет кириллицы', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.tsx?$/.test(file) && !file.startsWith('i18n/locales/'));
  const found = files.flatMap((file) =>
    visibleCode(readFileSync(join(SRC, file), 'utf8'))
      .filter((line) => /[А-Яа-яЁё]/.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  );
  expect(found).toEqual([]);
});
