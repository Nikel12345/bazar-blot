import { cardPoints, cardPower, isTrump, type Card, type Rank, type Strain, type Suit } from '@blot/engine';

const REVERSE: Record<Suit, Suit> = { S: 'C', C: 'S', H: 'D', D: 'H' };

/** «Обратная масть» из настроек клона — масть того же цвета: пики ↔ крести, бубны ↔ черви. */
export function reverseSuit(suit: Suit): Suit {
  return REVERSE[suit];
}

export function ofSuit(cards: readonly Card[], suit: Suit): Card[] {
  return cards.filter((c) => c.suit === suit);
}

export function holds(cards: readonly Card[], suit: Suit, rank: Rank): boolean {
  return cards.some((c) => c.suit === suit && c.rank === rank);
}

export function countRank(cards: readonly Card[], rank: Rank): number {
  return cards.filter((c) => c.rank === rank).length;
}

/** Старшая карта (козырь старше любой некозырной). */
export function strongest(cards: readonly Card[], strain: Strain): Card {
  return cards.reduce((best, c) => (strength(c, strain) > strength(best, strain) ? c : best));
}

/** Младшая карта: сначала самая дешёвая по очкам, затем самая слабая. */
export function cheapest(cards: readonly Card[], strain: Strain): Card {
  const cost = (c: Card) => (isTrump(c, strain) ? 1000 : 0) + cardPoints(c, strain) * 10 + cardPower(c, strain);
  return cards.reduce((best, c) => (cost(c) < cost(best) ? c : best));
}

/** Самая дорогая по очкам карта. */
export function richest(cards: readonly Card[], strain: Strain): Card {
  const value = (c: Card) => cardPoints(c, strain) * 10 + cardPower(c, strain);
  return cards.reduce((best, c) => (value(c) > value(best) ? c : best));
}

function strength(card: Card, strain: Strain): number {
  return (isTrump(card, strain) ? 100 : 0) + cardPower(card, strain);
}
