import { describe, expect, it } from 'vitest';
import { STRAINS, type Seat } from '@blot/engine';
import { botPlayer, createRng, forcedContract, playOut, randomHands, randomPlayer } from './sim';

describe('розыгрыш ботами', () => {
  it('боты всегда ходят по правилам и доигрывают раздачу', { timeout: 60_000 }, () => {
    const rng = createRng(7);
    const bot = botPlayer();
    for (let i = 0; i < 100; i++) {
      const strain = STRAINS[i % STRAINS.length];
      const deal = forcedContract(randomHands(rng), (i % 4) as Seat, ((i >> 2) % 4) as Seat, strain);
      const done = playOut(deal, [bot, bot, bot, bot], rng);
      expect(done.phase).toBe('finished');
      expect(done.result!.cardPoints[0] + done.result!.cardPoints[1]).toBe(162);
    }
  });

  it('пара ботов набирает заметно больше очков, чем пара случайных игроков', { timeout: 60_000 }, () => {
    const rng = createRng(11);
    const bot = botPlayer();
    let bots = 0;
    let randoms = 0;
    for (let i = 0; i < 150; i++) {
      const hands = randomHands(rng);
      const strain = STRAINS[i % STRAINS.length];
      const declarer = (i % 4) as Seat;
      // Одни и те же карты играем дважды, поменяв команды местами.
      const a = playOut(forcedContract(hands, 0, declarer, strain), [bot, randomPlayer, bot, randomPlayer], rng);
      const b = playOut(forcedContract(hands, 0, declarer, strain), [randomPlayer, bot, randomPlayer, bot], rng);
      bots += a.result!.cardPoints[0] + b.result!.cardPoints[1];
      randoms += a.result!.cardPoints[1] + b.result!.cardPoints[0];
    }
    const share = bots / (bots + randoms);
    console.log(`доля очков ботов против случайных: ${(share * 100).toFixed(1)}%`);
    expect(share).toBeGreaterThan(0.57);
  });
});
