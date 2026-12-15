import {
  applyAction,
  createDeck,
  createRng,
  dealFromHands,
  getPlayerView,
  legalActions,
  seatsFrom,
  shuffle,
  type Action,
  type Card,
  type DealState,
  type Rng,
  type Seat,
  type Strain,
} from '@blot/engine';
import { chooseCard } from '../src/play';
import { DEFAULT_RULES, type CloneRules } from '../src/rules';

/** Раздача, в которой `declarer` заказал `strain`, остальные спасовали; дальше розыгрыш. */
export function forcedContract(hands: Card[][], dealer: Seat, declarer: Seat, strain: Strain, value = 8): DealState {
  let deal = dealFromHands(dealer, hands);
  for (const seat of seatsFrom(deal.firstPlayer)) {
    if (seat === declarer) break;
    deal = applyAction(deal, { type: 'pass', seat });
  }
  deal = applyAction(deal, { type: 'bid', seat: declarer, value, strain });
  while (deal.phase === 'bidding') deal = applyAction(deal, { type: 'pass', seat: deal.turn! });
  return deal;
}

export function randomHands(rng: Rng): Card[][] {
  const deck = shuffle(createDeck(), rng);
  return [0, 1, 2, 3].map((i) => deck.slice(i * 8, i * 8 + 8));
}

export type Player = (deal: DealState, seat: Seat, rng: Rng) => Action;

export const randomPlayer: Player = (deal, seat, rng) => {
  const actions = legalActions(deal, seat);
  return actions[Math.floor(rng() * actions.length)];
};

export function botPlayer(rules: CloneRules = DEFAULT_RULES): Player {
  return (deal, seat) => {
    const view = getPlayerView(deal, seat);
    const card = chooseCard(view, rules);
    if (!card) throw new Error('Бот не нашёл хода');
    return { type: 'play', seat, card };
  };
}

/** Доигрывает розыгрыш: игроки по местам. */
export function playOut(deal: DealState, players: Player[], rng: Rng): DealState {
  while (deal.phase === 'playing') {
    const seat = deal.turn!;
    deal = applyAction(deal, players[seat](deal, seat, rng));
  }
  return deal;
}

export { createRng };

/** Переменная окружения для необязательных прогонов (арена, калибровка). */
export function env(name: string): string | undefined {
  return (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[name];
}
