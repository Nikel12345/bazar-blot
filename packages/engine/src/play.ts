import { cardPower, isTrump, type Card, type Strain, type Suit } from './cards';
import { teamOf, type Seat } from './seats';

export interface PlayedCard {
  seat: Seat;
  card: Card;
  /** Объявление при ходе дамой или королём козыря у владельца блота. */
  announce?: 'blot' | 'reblot';
}

export interface Trick {
  leader: Seat;
  cards: PlayedCard[];
  /** Кто взял взятку; null, пока взятка не закончена. */
  winner: Seat | null;
}

function beats(card: Card, best: Card, led: Suit, strain: Strain): boolean {
  const cardTrump = isTrump(card, strain);
  const bestTrump = isTrump(best, strain);
  if (cardTrump !== bestTrump) return cardTrump;
  if (!cardTrump && card.suit !== led) return false;
  return cardPower(card, strain) > cardPower(best, strain);
}

/** Кто сейчас берёт взятку (или взял, если положены все 4 карты). */
export function trickWinner(cards: readonly PlayedCard[], strain: Strain): Seat {
  if (cards.length === 0) throw new Error('Во взятке нет карт');
  const led = cards[0].card.suit;
  let best = cards[0];
  for (const played of cards.slice(1)) {
    if (beats(played.card, best.card, led, strain)) best = played;
  }
  return best.seat;
}

/**
 * Какими картами игрок может походить.
 * - В масть ходить обязательно.
 * - При ходе с козыря нужно перебить старший козырь на столе (даже партнёра), если есть чем,
 *   иначе — любой козырь.
 * - Нет масти: если взятку берёт соперник — козырять (перебивая его козырь, если есть чем);
 *   если берёт партнёр — любая карта.
 */
export function legalCards(
  hand: readonly Card[],
  trick: readonly PlayedCard[],
  strain: Strain,
  seat: Seat,
): Card[] {
  if (trick.length === 0) return [...hand];

  const led = trick[0].card.suit;
  const trumpSuit = strain === 'NT' ? null : strain;
  const follow = hand.filter((c) => c.suit === led);
  const highestTrump = Math.max(
    -1,
    ...trick.filter((p) => isTrump(p.card, strain)).map((p) => cardPower(p.card, strain)),
  );
  const overTrump = (trumps: Card[]): Card[] => {
    const higher = trumps.filter((c) => cardPower(c, strain) > highestTrump);
    return higher.length > 0 ? higher : trumps;
  };

  if (led === trumpSuit) return follow.length > 0 ? overTrump(follow) : [...hand];
  if (follow.length > 0) return follow;
  if (trumpSuit === null) return [...hand];

  const winner = trickWinner(trick, strain);
  if (teamOf(winner) === teamOf(seat)) return [...hand];

  const trumps = hand.filter((c) => c.suit === trumpSuit);
  return trumps.length > 0 ? overTrump(trumps) : [...hand];
}
