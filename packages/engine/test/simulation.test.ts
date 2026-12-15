import { describe, expect, it } from 'vitest';
import {
  SEATS,
  applyMatchAction,
  bidRank,
  cardId,
  createDeck,
  createMatch,
  createRng,
  isDealOver,
  legalActions,
  shuffle,
  startNextDeal,
  type Action,
  type MatchState,
  type Rng,
} from '../src';

type BidAction = Extract<Action, { type: 'bid' }>;

/** Случайный, но допустимый ход: чаще пас, иногда минимальная заявка, изредка контр. */
function randomAction(match: MatchState, rng: Rng): Action {
  const deal = match.deal;
  if (deal.phase === 'bidding') {
    for (const seat of SEATS) {
      const special = legalActions(deal, seat).find((a) => a.type === 'contra' || a.type === 'recontra');
      if (special && rng() < 0.03) return special;
    }
    const actions = legalActions(deal, deal.turn!);
    const bids = actions.filter((a): a is BidAction => a.type === 'bid');
    if (bids.length > 0 && rng() < 0.3) {
      const lowest = Math.min(...bids.map((b) => bidRank(b.value)));
      const options = bids.filter((b) => bidRank(b.value) === lowest);
      return options[Math.floor(rng() * options.length)];
    }
    return actions.find((a) => a.type === 'pass')!;
  }
  const actions = legalActions(deal, deal.turn!);
  expect(actions.length).toBeGreaterThan(0);
  return actions[Math.floor(rng() * actions.length)];
}

function checkFinishedDeal(match: MatchState): void {
  const { deal } = match;
  const result = deal.result!;
  expect(result.cardPoints[0] + result.cardPoints[1]).toBe(162);
  expect(result.tricksWon[0] + result.tricksWon[1]).toBe(8);
  expect(deal.hands.every((h) => h.length === 0)).toBe(true);
  const played = deal.tricks.flatMap((t) => t.cards.map((p) => cardId(p.card)));
  expect(new Set(played).size).toBe(32);
}

describe('полные матчи со случайными ходами', () => {
  it.each(Array.from({ length: 25 }, (_, i) => i + 1))('матч с зерном %i доигрывается до победы', (seed) => {
    const rng = createRng(seed);
    let match = createMatch(shuffle(createDeck(), rng), { firstDealer: (seed % 4) as 0 | 1 | 2 | 3 });

    for (let steps = 0; match.winner === null; steps++) {
      expect(steps).toBeLessThan(100_000);
      if (isDealOver(match)) {
        if (match.deal.phase === 'finished') checkFinishedDeal(match);
        match = startNextDeal(match, shuffle(createDeck(), rng));
        continue;
      }
      match = applyMatchAction(match, randomAction(match, rng));
    }

    const sum = match.history.reduce<[number, number]>(
      (acc, rec) => [acc[0] + (rec.result?.score[0] ?? 0), acc[1] + (rec.result?.score[1] ?? 0)],
      [0, 0],
    );
    expect(sum).toEqual(match.scores);
    expect(Math.max(...match.scores)).toBeGreaterThanOrEqual(151);
    expect(match.scores[match.winner]).toBeGreaterThan(match.scores[1 - match.winner]);
  });
});
