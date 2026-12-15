import { RANKS, SUITS, naturalIndex, plainIndex, type Card, type Rank, type Strain, type Suit } from './cards';
import { seatsFrom, teamOf, type Seat, type Team } from './seats';

/** terz — 3 карты подряд, fifty — 4, hundred — 5 и больше, kare — четыре одинаковых. */
export type ComboKind = 'terz' | 'fifty' | 'hundred' | 'kare';

export interface Combination {
  kind: ComboKind;
  points: number;
  cards: Card[];
  /** Масть последовательности; у каре — null. */
  suit: Suit | null;
  /** Старшая карта последовательности или достоинство каре. */
  top: Rank;
}

export const TERZ_POINTS = 20;
export const FIFTY_POINTS = 50;
export const HUNDRED_POINTS = 100;
export const BLOT_POINTS = 20;

/** Все последовательности из 3+ карт одной масти. 6–8 карт подряд считаются как «100». */
export function findSequences(hand: readonly Card[]): Combination[] {
  const result: Combination[] = [];
  for (const suit of SUITS) {
    const present = new Set(hand.filter((c) => c.suit === suit).map((c) => naturalIndex(c.rank)));
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 3) {
        const kind: ComboKind = run.length === 3 ? 'terz' : run.length === 4 ? 'fifty' : 'hundred';
        const points = kind === 'terz' ? TERZ_POINTS : kind === 'fifty' ? FIFTY_POINTS : HUNDRED_POINTS;
        result.push({
          kind,
          points,
          cards: run.map((i) => ({ suit, rank: RANKS[i] })),
          suit,
          top: RANKS[run[run.length - 1]],
        });
      }
      run = [];
    };
    for (let i = 0; i < RANKS.length; i++) {
      if (present.has(i)) run.push(i);
      else flush();
    }
    flush();
  }
  return result;
}

/** Очки каре; 0 — каре не считается (семёрки, восьмёрки, девятки в бескозырной). */
export function karePoints(rank: Rank, strain: Strain): number {
  if (rank === '7' || rank === '8') return 0;
  if (strain === 'NT') {
    if (rank === 'A') return 190;
    if (rank === '9') return 0;
    return 100;
  }
  if (rank === 'J') return 200;
  if (rank === '9') return 150;
  return 100;
}

export function findKares(hand: readonly Card[], strain: Strain): Combination[] {
  const result: Combination[] = [];
  for (const rank of RANKS) {
    const cards = hand.filter((c) => c.rank === rank);
    if (cards.length !== 4) continue;
    const points = karePoints(rank, strain);
    if (points > 0) result.push({ kind: 'kare', points, cards, suit: null, top: rank });
  }
  return result;
}

/** Все комбинации на руке. Одна карта может входить и в каре, и в последовательность. */
export function findCombinations(hand: readonly Card[], strain: Strain): Combination[] {
  return [...findKares(hand, strain), ...findSequences(hand)];
}

/**
 * Ключ для сравнения: очки → каре старше последовательности с теми же очками →
 * старшая карта → козырная последовательность старше некозырной.
 */
function comboKey(combo: Combination, strain: Strain): number[] {
  const isKare = combo.kind === 'kare';
  return [
    combo.points,
    isKare ? 1 : 0,
    isKare ? plainIndex(combo.top) : naturalIndex(combo.top),
    combo.suit !== null && combo.suit === strain ? 1 : 0,
  ];
}

/** > 0 — `a` старше, < 0 — `b` старше, 0 — равны (тогда выигрывает объявленная раньше). */
export function compareCombos(a: Combination, b: Combination, strain: Strain): number {
  const ka = comboKey(a, strain);
  const kb = comboKey(b, strain);
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return ka[i] - kb[i];
  }
  return 0;
}

export function bestCombination(combos: readonly Combination[], strain: Strain): Combination | null {
  let best: Combination | null = null;
  for (const combo of combos) {
    if (best === null || compareCombos(combo, best, strain) > 0) best = combo;
  }
  return best;
}

export interface Declarations {
  /** Все комбинации каждого игрока (по местам). */
  combos: Combination[][];
  /** Лучшая комбинация каждого игрока. */
  best: (Combination | null)[];
  /** Чья комбинация оказалась старшей за столом. */
  winnerSeat: Seat | null;
  winnerTeam: Team | null;
  /** Засчитанные очки комбинаций: всё у команды-победителя, у другой — 0. */
  points: [number, number];
}

/**
 * Сравнение комбинаций за столом. Засчитываются все комбинации команды,
 * у которой лучшая; при полном равенстве — у той, кто объявил раньше.
 */
export function resolveDeclarations(
  hands: readonly (readonly Card[])[],
  strain: Strain,
  firstPlayer: Seat,
): Declarations {
  const combos = hands.map((hand) => findCombinations(hand, strain));
  const best = combos.map((list) => bestCombination(list, strain));

  let winnerSeat: Seat | null = null;
  for (const seat of seatsFrom(firstPlayer)) {
    const combo = best[seat];
    if (!combo) continue;
    if (winnerSeat === null || compareCombos(combo, best[winnerSeat]!, strain) > 0) winnerSeat = seat;
  }

  const points: [number, number] = [0, 0];
  const winnerTeam = winnerSeat === null ? null : teamOf(winnerSeat);
  if (winnerTeam !== null) {
    for (const seat of seatsFrom(0)) {
      if (teamOf(seat) !== winnerTeam) continue;
      points[winnerTeam] += combos[seat].reduce((sum, c) => sum + c.points, 0);
    }
  }
  return { combos, best, winnerSeat, winnerTeam, points };
}

/** У кого блот — дама и король козыря на одной руке. В бескозырной игре блота нет. */
export function findBlotSeat(hands: readonly (readonly Card[])[], strain: Strain): Seat | null {
  if (strain === 'NT') return null;
  for (const seat of seatsFrom(0)) {
    const hand = hands[seat];
    const hasKing = hand.some((c) => c.suit === strain && c.rank === 'K');
    const hasQueen = hand.some((c) => c.suit === strain && c.rank === 'Q');
    if (hasKing && hasQueen) return seat;
  }
  return null;
}
