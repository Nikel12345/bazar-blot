/** Масти: S — пики, H — черви, D — бубны, C — крести. */
export const SUITS = ['S', 'H', 'D', 'C'] as const;
export type Suit = (typeof SUITS)[number];

/**
 * Достоинства в естественном порядке.
 * Этот же порядок используется для последовательностей (терз, 50, 100).
 */
export const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Rank = (typeof RANKS)[number];

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
}

/** Вид игры: козырная масть или 'NT' — без козыря. */
export type Strain = Suit | 'NT';
export const STRAINS: readonly Strain[] = [...SUITS, 'NT'];

/** Короткая запись карты: «10H», «AS», «JD». */
export function cardId(card: Card): string {
  return `${card.rank}${card.suit}`;
}

export function parseCard(id: string): Card {
  const suit = id.slice(-1) as Suit;
  const rank = id.slice(0, -1) as Rank;
  if (!SUITS.includes(suit) || !RANKS.includes(rank)) {
    throw new Error(`Неизвестная карта: ${id}`);
  }
  return { suit, rank };
}

/** Разбирает строку вида «JH 9H AS 10S». */
export function parseCards(ids: string): Card[] {
  return ids.trim().split(/\s+/).filter(Boolean).map(parseCard);
}

export function sameCard(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}

/** Колода из 32 карт. */
export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}

/** Старшинство в козырной масти, от младшей к старшей: В > 9 > Т > 10 > К > Д > 8 > 7. */
const TRUMP_ORDER: readonly Rank[] = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'];
/** Старшинство в некозырной масти и в бескозырной игре: Т > 10 > К > Д > В > 9 > 8 > 7. */
const PLAIN_ORDER: readonly Rank[] = ['7', '8', '9', 'J', 'Q', 'K', '10', 'A'];

export function isTrump(card: Card, strain: Strain): boolean {
  return strain !== 'NT' && card.suit === strain;
}

/** Сила карты внутри её масти: чем больше число, тем старше карта. */
export function cardPower(card: Card, strain: Strain): number {
  return (isTrump(card, strain) ? TRUMP_ORDER : PLAIN_ORDER).indexOf(card.rank);
}

/** Позиция в естественном порядке 7-8-9-10-В-Д-К-Т. */
export function naturalIndex(rank: Rank): number {
  return RANKS.indexOf(rank);
}

/** Позиция в некозырном старшинстве (Т старше 10, 10 старше К и т.д.). */
export function plainIndex(rank: Rank): number {
  return PLAIN_ORDER.indexOf(rank);
}

const TRUMP_POINTS: Record<Rank, number> = {
  '7': 0, '8': 0, '9': 14, '10': 10, J: 20, Q: 3, K: 4, A: 11,
};
const PLAIN_POINTS: Record<Rank, number> = {
  '7': 0, '8': 0, '9': 0, '10': 10, J: 2, Q: 3, K: 4, A: 11,
};
const NO_TRUMP_POINTS: Record<Rank, number> = { ...PLAIN_POINTS, A: 19 };

/** Очки карты в зависимости от вида игры. В любом виде игры колода даёт 152 очка. */
export function cardPoints(card: Card, strain: Strain): number {
  if (strain === 'NT') return NO_TRUMP_POINTS[card.rank];
  return card.suit === strain ? TRUMP_POINTS[card.rank] : PLAIN_POINTS[card.rank];
}
