import { describe, expect, it } from 'vitest';
import {
  STRAINS,
  applyAction,
  cardPoints,
  legalCards,
  nextSeat,
  teamOf,
  trickWinner,
  type Card,
  type PlayedCard,
  type Seat,
  type Strain,
  type Team,
} from '@blot/engine';
import { solveOpen } from '../src/solver';
import { botPlayer, createRng, env, forcedContract, randomHands } from './sim';

/** Полный перебор без отсечений — эталон для проверки. */
function bruteForce(hands: Card[][], trick: PlayedCard[], turn: Seat, strain: Strain, team: Team): number {
  if (trick.length === 4) {
    const winner = trickWinner(trick, strain);
    const last = hands[0].length === 0;
    const points = trick.reduce((s, p) => s + cardPoints(p.card, strain), 0) + (last ? 10 : 0);
    const gain = teamOf(winner) === team ? points : 0;
    return last ? gain : gain + bruteForce(hands, [], winner, strain, team);
  }
  const values = legalCards(hands[turn], trick, strain, turn).map((card) => {
    const next = hands.map((h, s) => (s === turn ? h.filter((c) => c !== card) : h));
    return bruteForce(next, [...trick, { seat: turn, card }], nextSeat(turn), strain, team);
  });
  return teamOf(turn) === team ? Math.max(...values) : Math.min(...values);
}

describe('точный розыгрыш с открытыми картами', () => {
  it('совпадает с полным перебором на концовках из трёх взяток', { timeout: 60_000 }, () => {
    const rng = createRng(1);
    const bot = botPlayer();
    for (let i = 0; i < 40; i++) {
      const strain = STRAINS[i % 5];
      let deal = forcedContract(randomHands(rng), (i % 4) as Seat, ((i >> 2) % 4) as Seat, strain);
      // Доигрываем до 6-й взятки и ещё 0–3 карты внутри неё.
      const extra = i % 4;
      while (deal.tricks.length < 6 || deal.tricks[5].cards.length < extra) {
        deal = applyAction(deal, bot(deal, deal.turn!, rng));
      }
      const trick = deal.tricks[deal.tricks.length - 1].cards;
      const team = (i % 2) as Team;
      expect(solveOpen(deal.hands, trick, deal.turn!, strain, team)).toBe(
        bruteForce(deal.hands, [...trick], deal.turn!, strain, team),
      );
    }
  });

  it('совпадает с полным перебором на случайных тройках карт при любом козыре', { timeout: 60_000 }, () => {
    const rng = createRng(3);
    for (let i = 0; i < 1000; i++) {
      const hands = randomHands(rng).map((hand) => hand.slice(0, 3));
      const strain = STRAINS[i % 5];
      const turn = (i % 4) as Seat;
      expect(solveOpen(hands, [], turn, strain, 0), `${strain} ${i}`).toBe(bruteForce(hands, [], turn, strain, 0));
    }
  });

  it.runIf(env('BENCH'))('скорость', { timeout: 600_000 }, () => {
    const rng = createRng(9);
    const bot = botPlayer();
    for (const left of [4, 5, 6, 7, 8]) {
      let total = 0;
      let worst = 0;
      const n = left >= 7 ? 5 : 30;
      for (let i = 0; i < n; i++) {
        let deal = forcedContract(randomHands(rng), (i % 4) as Seat, 0, STRAINS[i % 5]);
        while (8 - deal.tricks.length + 1 > left || deal.tricks[deal.tricks.length - 1].cards.length > 0) {
          deal = applyAction(deal, bot(deal, deal.turn!, rng));
        }
        const t = performance.now();
        solveOpen(deal.hands, [], deal.turn!, deal.contract!.strain, 0);
        const dt = performance.now() - t;
        total += dt;
        worst = Math.max(worst, dt);
      }
      console.log(`осталось взяток ${left}: в среднем ${(total / n).toFixed(1)} мс, худшее ${worst.toFixed(1)} мс`);
    }
  });
});
