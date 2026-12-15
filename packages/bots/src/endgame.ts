import { SEATS, cardId, createRng, type Card, type Rng, type Seat } from '@blot/engine';
import { canHold, type Knowledge } from './knowledge';
import { solveMoves } from './solver';

/** С какого числа карт на руке бот досчитывает раздачу точно. */
export const ENDGAME_CARDS = 4;
const SAMPLES = 24;
/** На медленном устройстве перебираем меньше раскладов, но не меньше восьми. */
const BUDGET_MS = 150;
const MIN_SAMPLES = 8;

/**
 * Конец раздачи: раскладываем невидимые карты по рукам всеми способами, совместимыми с тем,
 * что известно за столом, в каждом раскладе считаем розыгрыш до конца точно
 * и выбираем карту, которая в среднем приносит команде больше очков.
 */
export function endgameCard(k: Knowledge, legal: readonly Card[]): Card | null {
  const rng = createRng(seedOf(k));
  const totals = legal.map(() => 0);
  let worlds = 0;
  const start = performance.now();
  for (let i = 0; i < SAMPLES; i++) {
    if (worlds >= MIN_SAMPLES && performance.now() - start > BUDGET_MS) break;
    const hands = sampleHands(k, rng);
    if (!hands) continue;
    solveMoves(hands, k.trick, k.me, k.strain, k.team, legal).forEach((v, j) => (totals[j] += v));
    worlds++;
  }
  if (worlds === 0) return null;
  let best = 0;
  for (let j = 1; j < legal.length; j++) if (totals[j] > totals[best]) best = j;
  return legal[best];
}

/** Случайный расклад невидимых карт по рукам с учётом всех ограничений. */
export function sampleHands(k: Knowledge, rng: Rng): Card[][] | null {
  const others = SEATS.filter((s) => s !== k.me);
  const holders = new Map<Card, Seat[]>(k.unseen.map((c) => [c, others.filter((s) => canHold(k, s, c))]));
  // Сначала карты, у которых меньше всего возможных владельцев.
  const cards = [...k.unseen].sort((a, b) => holders.get(a)!.length - holders.get(b)!.length);
  for (let attempt = 0; attempt < 30; attempt++) {
    const room = SEATS.map((s) => (s === k.me ? 0 : k.view.handSizes[s]));
    const hands: Card[][] = SEATS.map((s) => (s === k.me ? [...k.hand] : []));
    let ok = true;
    for (const card of cards) {
      const options = holders.get(card)!.filter((s) => room[s] > 0);
      const total = options.reduce<number>((sum, s) => sum + room[s], 0);
      if (total === 0) {
        ok = false;
        break;
      }
      let pick = rng() * total;
      const seat = options.find((s) => (pick -= room[s]) < 0) ?? options[options.length - 1];
      hands[seat].push(card);
      room[seat]--;
    }
    if (ok) return hands;
  }
  return null;
}

/** Одинаковая позиция — одинаковые расклады: бот ходит воспроизводимо. */
function seedOf(k: Knowledge): number {
  let h = 2166136261;
  const text = k.hand.map(cardId).join('') + '|' + [...k.played].join('') + '|' + k.me;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
