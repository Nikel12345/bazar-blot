import { Fragment, createElement, type ReactNode } from 'react';

const PLACEHOLDER = /\{(\w+)\}/g;

/** Подставляет значения в строку словаря: format('раздача {n}', { n: 3 }) → «раздача 3». */
export function format(template: string, params: Record<string, string | number>): string {
  return template.replace(PLACEHOLDER, (whole, key: string) => (key in params ? String(params[key]) : whole));
}

/**
 * То же, но значения — элементы React. Так «Заказ {bid} — …» выделяет заявку жирным
 * при любом порядке слов в переводе.
 */
export function formatNodes(template: string, params: Record<string, ReactNode>): ReactNode[] {
  return template
    .split(/\{(\w+)\}/)
    .map((part, i) =>
      i % 2 === 0 ? part : createElement(Fragment, { key: i }, part in params ? params[part] : `{${part}}`),
    );
}

/** Имена подстановок в строке — по ним тест сверяет переводы с русским словарём. */
export function placeholders(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((match) => match[1]).sort();
}
