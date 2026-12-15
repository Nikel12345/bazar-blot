import { describe, it } from 'vitest';
import {
  STRAINS,
  cardPoints,
  cardPower,
  isTrump,
  legalActions,
  teamOf,
  trickWinner,
  type Card,
  type Seat,
} from '@blot/engine';
import { env, botPlayer, createRng, forcedContract, playOut, randomHands, randomPlayer, type Player } from './sim';

/** Простой жадный игрок: заход старшей картой, бьёт самой дешёвой берущей, иначе сбрасывает дешёвую. */
const greedyPlayer: Player = (deal, seat) => {
  const strain = deal.contract!.strain;
  const cards = legalActions(deal, seat).flatMap((a) => (a.type === 'play' ? [a.card] : []));
  const cost = (c: Card) => (isTrump(c, strain) ? 100 : 0) + cardPoints(c, strain) * 2 + cardPower(c, strain);
  const cheapest = (list: Card[]) => list.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const trick = deal.tricks[deal.tricks.length - 1].cards;
  let card: Card;
  if (trick.length === 0) card = cards.reduce((a, b) => (cost(b) > cost(a) ? b : a));
  else if (teamOf(trickWinner(trick, strain)) === teamOf(seat)) card = cheapest(cards);
  else {
    const winners = cards.filter((c) => trickWinner([...trick, { seat, card: c }], strain) === seat);
    card = cheapest(winners.length > 0 ? winners : cards);
  }
  return { type: 'play', seat, card };
};

/** Доля очков команды A, когда одни и те же раздачи играются дважды со сменой мест. */
function duel(a: Player, b: Player, deals: number, seed: number): number {
  const rng = createRng(seed);
  let pa = 0;
  let pb = 0;
  for (let i = 0; i < deals; i++) {
    const hands = randomHands(rng);
    const strain = STRAINS[i % STRAINS.length];
    const declarer = (i % 4) as Seat;
    const x = playOut(forcedContract(hands, 0, declarer, strain), [a, b, a, b], rng).result!;
    const y = playOut(forcedContract(hands, 0, declarer, strain), [b, a, b, a], rng).result!;
    pa += x.cardPoints[0] + y.cardPoints[1];
    pb += x.cardPoints[1] + y.cardPoints[0];
  }
  return pa / (pa + pb);
}

describe.runIf(env('ARENA'))('арена', () => {
  it('сравнение игроков в розыгрыше', { timeout: 600_000 }, () => {
    const bot = botPlayer();
    const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
    const n = Number(env('ARENA')) > 1 ? Number(env('ARENA')) : 400;
    console.log('бот против жадного:  ', pct(duel(bot, greedyPlayer, n, 1)));
    console.log('бот против случайного:', pct(duel(bot, randomPlayer, n, 2)));
  });
});
