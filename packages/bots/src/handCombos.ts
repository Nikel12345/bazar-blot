import { SUITS, findSequences, type Card, type Rank, type Suit } from '@blot/engine';
import { countRank, holds, ofSuit } from './cards';

/**
 * Комбинации руки из «Инструкции для программиста»:
 * С9, СВ, С9В — ровно три козыря с девяткой, валетом или обоими; К9, КВ, К9В — четыре и больше;
 * ДМ — туз, десятка и король некозырной масти, ДМ6 — туз и десятка из шести карт.
 */
export interface TrumpCombo {
  count: number;
  jack: boolean;
  nine: boolean;
  /** Тузы в некозырных мастях. */
  sideAces: number;
}

export function trumpCombo(hand: readonly Card[], trump: Suit): TrumpCombo {
  return {
    count: ofSuit(hand, trump).length,
    jack: holds(hand, trump, 'J'),
    nine: holds(hand, trump, '9'),
    sideAces: countRank(hand, 'A') - Number(holds(hand, trump, 'A')),
  };
}

export function isLongSuit(hand: readonly Card[], suit: Suit): boolean {
  if (!holds(hand, suit, 'A') || !holds(hand, suit, '10')) return false;
  return holds(hand, suit, 'K') || ofSuit(hand, suit).length >= 6;
}

export function hasLongSuit(hand: readonly Card[], except: Suit | null = null): boolean {
  return SUITS.some((s) => s !== except && isLongSuit(hand, s));
}

/** 43, 44. Какой заказ (8, 9 или 10) обещает рука в этой масти; null — такой комбинации нет. */
export function openingLevel(hand: readonly Card[], trump: Suit): 8 | 9 | 10 | null {
  const { count, jack, nine, sideAces } = trumpCombo(hand, trump);
  if (count < 3) return null;
  if (jack && nine) {
    if (count >= 4) return holds(hand, trump, 'A') || count >= 6 ? 10 : 9;
    return sideAces > 0 ? 9 : null;
  }
  if (jack) return count >= 4 || sideAces > 0 ? 8 : null;
  if (!nine) return null;
  if (count >= 4) return sideAces > 0 ? 8 : null;
  const sideHas = (...ranks: Rank[]) => SUITS.some((s) => s !== trump && ranks.every((r) => holds(hand, s, r)));
  return sideAces >= 2 || sideHas('A', '10') || sideHas('Q', 'K', 'A') ? 8 : null;
}

/** 45. На сколько перебить заказ соперника 10 или 11 в этой масти; 0 — не перебивать. */
export function highOvercall(hand: readonly Card[], trump: Suit): number {
  const { count, jack, nine, sideAces } = trumpCombo(hand, trump);
  if (count === 3 && nine && hasLongSuit(hand, trump)) return jack ? 2 : 1;
  if (count >= 4 && (jack || nine) && sideAces > 0) return jack && nine ? 2 : 1;
  return 0;
}

/** 45. То же без козыря: три туза — на две, туз и длинная масть — на одну. */
export function highNoTrumpOvercall(hand: readonly Card[]): number {
  const aces = countRank(hand, 'A');
  if (aces >= 3) return 2;
  return aces === 2 && hasLongSuit(hand) ? 1 : 0;
}

/**
 * 50. До скольких можно торговаться в козырной игре с такими комбинациями; null — в инструкции предела нет.
 * `teamAce` — туз есть у клона или показан игроком.
 */
export function trumpCeiling(hand: readonly Card[], trump: Suit, teamAce: boolean): number | null {
  const sequences = findSequences(hand);
  const blot = holds(hand, trump, 'K') && holds(hand, trump, 'Q');
  if (sequences.some((s) => s.kind === 'hundred')) {
    const voidSuit = SUITS.some((s) => ofSuit(hand, s).length === 0);
    if (!blot) return voidSuit || teamAce ? 20 : 19;
    if (holds(hand, trump, '9')) return null;
    return voidSuit || teamAce ? 21 : 19;
  }
  const fifties = sequences.filter((s) => s.kind === 'fifty');
  if (fifties.length > 0) {
    if (blot) return teamAce ? 18 : 16;
    if (fifties.some((s) => s.cards.some((c) => c.rank === 'J'))) return teamAce ? 15 : 14;
    return teamAce ? 14 : 12;
  }
  return sequences.length > 0 || fourOfAKind(hand) !== null ? null : 13;
}

/** Каре на руке (кроме семёрок и восьмёрок). */
export function fourOfAKind(hand: readonly Card[]): Rank | null {
  return (['J', '9', 'A', '10', 'K', 'Q'] as const).find((rank) => countRank(hand, rank) === 4) ?? null;
}

/** 52. На сколько поднять ставку на втором круге за комбинацию; 0 — не за что. */
export function secondRoundRaise(hand: readonly Card[]): number {
  if (countRank(hand, 'K') === 4 || countRank(hand, 'Q') === 4) return 5;
  const sequences = findSequences(hand);
  if (sequences.some((s) => s.kind !== 'terz')) return 3;
  return sequences.some((s) => s.top === 'A') ? 2 : 0;
}

/** 54. Сколько очков комбинаций может быть у заказавших в их козыре, если смотреть на мои карты. */
export function possibleTrumpBonus(hand: readonly Card[], trump: Suit): number {
  const order: Rank[] = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  let longest = 0;
  let run = 0;
  for (const rank of order) {
    run = holds(hand, trump, rank) ? 0 : run + 1;
    longest = Math.max(longest, run);
  }
  // Свободные карты могут лежать у разных игроков, поэтому это доля от 100, 50 и 20.
  const sequence = longest >= 5 ? 25 : longest === 4 ? 12 : longest === 3 ? 5 : 0;
  const kares = order.slice(2).filter((rank) => countRank(hand, rank) === 0).length;
  return sequence + kares;
}
