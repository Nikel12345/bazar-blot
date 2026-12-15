import { SUITS, bestCombination, findCombinations, type Card, type Strain, type Suit } from '@blot/engine';
import { holds, ofSuit } from './cards';

/**
 * Признаки руки для козырной игры в масти `trump`.
 * Веса подобраны регрессией по раздачам, сыгранным ботами (test/calibrate.test.ts).
 */
export function trumpFeatures(hand: readonly Card[], trump: Suit, leadFirst: boolean): number[] {
  const trumps = ofSuit(hand, trump);
  const side = SUITS.filter((s) => s !== trump);
  const has = (rank: Card['rank']) => (holds(trumps, trump, rank) ? 1 : 0);
  const sideCount = (pred: (suit: Suit) => boolean) => side.filter(pred).length;
  return [
    1,
    has('J'),
    has('9'),
    has('J') * has('9'),
    has('A'),
    has('10'),
    has('K') + has('Q'),
    trumps.length,
    Math.max(0, trumps.length - 3),
    sideCount((s) => holds(hand, s, 'A')),
    sideCount((s) => holds(hand, s, '10') && holds(hand, s, 'A')),
    sideCount((s) => holds(hand, s, '10') && !holds(hand, s, 'A')),
    sideCount((s) => holds(hand, s, 'K')),
    sideCount((s) => ofSuit(hand, s).length === 0),
    sideCount((s) => ofSuit(hand, s).length === 1),
    leadFirst ? 1 : 0,
  ];
}

/** Признаки руки для игры без козыря. */
export function noTrumpFeatures(hand: readonly Card[], leadFirst: boolean): number[] {
  const count = (pred: (suit: Suit) => boolean) => SUITS.filter(pred).length;
  const longest = Math.max(...SUITS.map((s) => ofSuit(hand, s).length));
  return [
    1,
    count((s) => holds(hand, s, 'A')),
    count((s) => holds(hand, s, 'A') && holds(hand, s, '10')),
    count((s) => holds(hand, s, '10') && !holds(hand, s, 'A')),
    count((s) => holds(hand, s, 'K') && holds(hand, s, 'A') && holds(hand, s, '10')),
    count((s) => holds(hand, s, 'K') && !(holds(hand, s, 'A') && holds(hand, s, '10'))),
    count((s) => holds(hand, s, 'Q')),
    longest,
    leadFirst ? 1 : 0,
  ];
}

const TRUMP_WEIGHTS = [41, 22.8, 11.3, 1.3, 7.6, 5.1, 0.9, 6.2, 8.1, 10.9, 1.4, 3.1, 0.9, 5.8, 0.5, 0.5];
const NO_TRUMP_WEIGHTS = [51.5, 20.6, 3.5, 6.1, 3, 1.6, 1.1, -1.1, -1.3];

function dot(a: readonly number[], b: readonly number[]): number {
  return a.reduce((sum, x, i) => sum + x * b[i], 0);
}

/** Сколько очков карт (из 162) в среднем возьмёт наша команда в этой игре, если о партнёре ничего не известно. */
export function expectedCardPoints(hand: readonly Card[], strain: Strain, leadFirst: boolean): number {
  return strain === 'NT'
    ? dot(noTrumpFeatures(hand, leadFirst), NO_TRUMP_WEIGHTS)
    : dot(trumpFeatures(hand, strain, leadFirst), TRUMP_WEIGHTS);
}

/**
 * Ожидаемые очки своих комбинаций и блота. Терз часто перебивают, «50» и старше — редко.
 * Блот засчитывается всегда.
 */
export function expectedBonus(hand: readonly Card[], strain: Strain): number {
  const combos = findCombinations(hand, strain);
  const best = bestCombination(combos, strain);
  let bonus = 0;
  if (best) {
    const chance = best.points >= 100 ? 0.95 : best.points >= 50 ? 0.8 : 0.45;
    bonus += chance * combos.reduce((sum, c) => sum + c.points, 0);
  }
  if (strain !== 'NT' && holds(hand, strain, 'K') && holds(hand, strain, 'Q')) bonus += 20;
  return bonus;
}
