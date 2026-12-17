import { describe, expect, it } from 'vitest';
import {
  SEATS,
  applyAction,
  createDeal,
  createDeck,
  createRng,
  dealFromHands,
  getPlayerView,
  shuffle,
  type Action,
  type DealState,
  type Seat,
} from '@blot/engine';
import { chooseAction } from '@blot/bots';
import { rotateView, shiftSeat, shiftView } from '../src/game/rotate';

/** Раздача, сыгранная ботами до конца, и все её действия. */
function playDeal(seed: number): { start: DealState; actions: Action[] } {
  const rng = createRng(seed);
  const start = createDeal(Math.floor(rng() * 4) as Seat, shuffle(createDeck(), rng));
  const actions: Action[] = [];
  let deal = start;
  while (deal.phase === 'bidding' || deal.phase === 'playing') {
    const action = chooseAction(getPlayerView(deal, deal.turn!))!;
    actions.push(action);
    deal = applyAction(deal, action);
  }
  return { start, actions };
}

describe('поворот стола', () => {
  const deals = Array.from({ length: 15 }, (_, i) => playDeal(i + 1));

  // Пересадим всех на shift мест и сыграем ту же раздачу: каждый должен увидеть ровно повёрнутый вид.
  it.each([1, 2, 3])('сдвиг на %i: повёрнутый вид совпадает с видом пересаженной раздачи', (shift) => {
    for (const { start, actions } of deals) {
      let deal = start;
      let moved = dealFromHands(
        shiftSeat(start.dealer, shift),
        SEATS.map((seat) => start.initialHands[(seat + shift) % 4]),
      );
      for (const action of [null, ...actions]) {
        if (action) {
          deal = applyAction(deal, action);
          moved = applyAction(moved, { ...action, seat: shiftSeat(action.seat, shift) });
        }
        for (const seat of SEATS) {
          expect(shiftView(getPlayerView(deal, seat), shift)).toEqual(getPlayerView(moved, shiftSeat(seat, shift)));
        }
      }
      expect(deal.result === null).toBe(deal.phase === 'redeal');
    }
  });

  it('вы всегда на месте 0, ваша команда — первая', () => {
    const { start, actions } = deals[6];
    const deal = actions.reduce(applyAction, start);
    for (const seat of SEATS) {
      const view = rotateView(getPlayerView(deal, seat));
      expect(view.seat).toBe(0);
      if (view.result) expect(view.result.score).toEqual(seat % 2 ? [...deal.result!.score].reverse() : deal.result!.score);
    }
  });
});
