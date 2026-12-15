import { it } from 'vitest';
import { STRAINS, applyAction, getPlayerView, type Seat } from '@blot/engine';
import { chooseCard } from '../src/play';
import { DEFAULT_RULES } from '../src/rules';
import { createRng, env, forcedContract, randomHands } from './sim';

it.runIf(env('TIMING'))('время хода бота', { timeout: 600_000 }, () => {
  const rng = createRng(4);
  const times = new Map<number, number[]>();
  for (let i = 0; i < 60; i++) {
    let deal = forcedContract(randomHands(rng), (i % 4) as Seat, ((i >> 2) % 4) as Seat, STRAINS[i % 5]);
    while (deal.phase === 'playing') {
      const seat = deal.turn!;
      const view = getPlayerView(deal, seat);
      const t = performance.now();
      const card = chooseCard(view, DEFAULT_RULES)!;
      const dt = performance.now() - t;
      const list = times.get(view.hand.length) ?? [];
      list.push(dt);
      times.set(view.hand.length, list);
      deal = applyAction(deal, { type: 'play', seat, card });
    }
  }
  for (const [n, list] of [...times].sort((a, b) => b[0] - a[0])) {
    const avg = list.reduce((a, b) => a + b, 0) / list.length;
    console.log(`карт ${n}: среднее ${avg.toFixed(1)} мс, максимум ${Math.max(...list).toFixed(1)} мс`);
  }
});
