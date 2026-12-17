import type { Strain } from './cards';
import type { Seat, Team } from './seats';

/**
 * Заявки идут от 8 (в десятках очков: 8 = 80 очков). На bazarblot.am число сверху не ограничено,
 * 99 — только чтобы перечислить допустимые заявки; больше 16 можно набрать лишь с комбинациями.
 * Капут — отдельная заявка, старше любого числа, стоит 25.
 */
export const MIN_BID = 8;
export const MAX_BID = 99;
/** Сколько балов стоит заявка «капут» и сколько получает команда, взявшая все взятки. */
export const CAPOT_BALLS = 25;

export type BidValue = number | 'capot';

export interface Bid {
  seat: Seat;
  value: BidValue;
  strain: Strain;
}

/** Действие в торге: заявка, пас, контр или реконтр. */
export type Call =
  | { type: 'bid'; seat: Seat; value: BidValue; strain: Strain }
  | { type: 'pass'; seat: Seat }
  | { type: 'contra'; seat: Seat }
  | { type: 'recontra'; seat: Seat };

/** Итог торга. */
export interface Contract {
  declarer: Seat;
  team: Team;
  value: BidValue;
  strain: Strain;
  contra: boolean;
  recontra: boolean;
}

/** Числовой ранг заявки для сравнения: капут старше любого числа. */
export function bidRank(value: BidValue): number {
  return value === 'capot' ? MAX_BID + 1 : value;
}

/** Стоимость заявки в балах до умножения. */
export function bidBalls(value: BidValue): number {
  return value === 'capot' ? CAPOT_BALLS : value;
}

/** Все значения заявки, которые перебивают текущую высшую. Масть на старшинство не влияет. */
export function bidValuesAbove(high: BidValue | null): BidValue[] {
  if (high === 'capot') return [];
  const values: BidValue[] = [];
  const from = high === null ? MIN_BID : bidRank(high) + 1;
  for (let v = from; v <= MAX_BID; v++) values.push(v);
  values.push('capot');
  return values;
}

/** Множитель заказа: бескозырная ×2, контр ×2, реконтр ×4; множители перемножаются. */
export function contractMultiplier(contract: Pick<Contract, 'strain' | 'contra' | 'recontra'>): number {
  const noTrump = contract.strain === 'NT' ? 2 : 1;
  const doubling = contract.recontra ? 4 : contract.contra ? 2 : 1;
  return noTrump * doubling;
}

export function sameCall(a: Call, b: Call): boolean {
  if (a.type !== b.type || a.seat !== b.seat) return false;
  if (a.type === 'bid' && b.type === 'bid') return a.value === b.value && a.strain === b.strain;
  return true;
}
