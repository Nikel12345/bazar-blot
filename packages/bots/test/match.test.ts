import { describe, expect, it } from 'vitest';
import {
  applyMatchAction,
  createDeck,
  createMatch,
  getPlayerView,
  isDealOver,
  shuffle,
  startNextDeal,
  type MatchState,
  type Rng,
  type Seat,
} from '@blot/engine';
import { chooseAction } from '../src';
import { createRng, env } from './sim';

/** Ход бота на месте, где сейчас очередь. */
function botStep(match: MatchState): MatchState {
  const seat = match.deal.turn as Seat;
  const action = chooseAction(getPlayerView(match.deal, seat));
  expect(action).not.toBeNull();
  return applyMatchAction(match, action!);
}

function playMatch(rng: Rng, onDeal?: (m: MatchState) => void): MatchState {
  let match = createMatch(shuffle(createDeck(), rng), { firstDealer: Math.floor(rng() * 4) as Seat });
  for (let steps = 0; match.winner === null; steps++) {
    expect(steps).toBeLessThan(20_000);
    if (isDealOver(match)) {
      onDeal?.(match);
      match = startNextDeal(match, shuffle(createDeck(), rng));
      continue;
    }
    match = botStep(match);
  }
  onDeal?.(match);
  return match;
}

describe('матчи ботов', () => {
  it('четыре бота доигрывают матчи по правилам', { timeout: 60_000 }, () => {
    const rng = createRng(3);
    for (let i = 0; i < 5; i++) {
      const match = playMatch(rng);
      expect(Math.max(...match.scores)).toBeGreaterThanOrEqual(151);
    }
  });

  it.runIf(env('STATS'))('статистика торга', { timeout: 600_000 }, () => {
    const rng = createRng(17);
    const stats = { deals: 0, redeal: 0, made: 0, contra: 0, recontra: 0, nt: 0, capot: 0, capotMade: 0 };
    const values = new Map<string, number>();
    const madeBy = new Map<string, [number, number]>();
    for (let i = 0; i < Number(env('STATS')) || 0; i++) {
      playMatch(rng, (m) => {
        stats.deals++;
        const r = m.deal.result;
        if (!r) return void stats.redeal++;
        const v = String(r.contract.value);
        values.set(v, (values.get(v) ?? 0) + 1);
        const mb = madeBy.get(v) ?? [0, 0];
        mb[0]++;
        if (r.made) mb[1]++;
        madeBy.set(v, mb);
        if (r.made) stats.made++;
        if (r.contract.contra) stats.contra++;
        if (r.contract.recontra) stats.recontra++;
        if (r.contract.strain === 'NT') stats.nt++;
        if (r.contract.value === 'capot') stats.capot++;
        if (r.contract.value === 'capot' && r.made) stats.capotMade++;
      });
    }
    const played = stats.deals - stats.redeal;
    console.log(`раздач ${stats.deals}, пересдач ${stats.redeal}, сыграно ${played}`);
    console.log(`выполнено ${((stats.made / played) * 100).toFixed(0)}%, контр ${stats.contra}, реконтр ${stats.recontra}, без козыря ${stats.nt}, капут ${stats.capot} (выполнен ${stats.capotMade})`);
    console.log('заказы (сколько / выполнено):', [...madeBy.entries()].sort((a, b) => (a[0] === 'capot' ? 99 : +a[0]) - (b[0] === 'capot' ? 99 : +b[0])).map(([v, [n, ok]]) => `${v}: ${n}/${ok}`).join(', '));
  });
});
