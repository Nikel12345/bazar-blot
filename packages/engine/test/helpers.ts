import {
  applyAction,
  cardId,
  dealFromHands,
  legalActions,
  parseCard,
  parseCards,
  seatsFrom,
  type BidValue,
  type Card,
  type DealState,
  type Seat,
  type Strain,
} from '../src';

/**
 * Раздача A (полная колода):
 * 0: В♥ 9♥ Т♠ 10♠ К♠ Д♠ 7♦ 8♦  — терз Д-К-Т пик
 * 1: Т♥ 10♥ Т♦ 10♦ К♦ Д♦ В♦ 9♦ — «100» в бубнах (6 карт подряд)
 * 2: К♥ Д♥ В♠ 9♠ 8♠ 7♠ Т♣ 10♣ — терз 7-8-9 пик, блот при козыре черви
 * 3: 8♥ 7♥ К♣ Д♣ В♣ 9♣ 8♣ 7♣ — два терза в трефах
 */
export const DEAL_A: Card[][] = [
  'JH 9H AS 10S KS QS 7D 8D',
  'AH 10H AD 10D KD QD JD 9D',
  'KH QH JS 9S 8S 7S AC 10C',
  '8H 7H KC QC JC 9C 8C 7C',
].map(parseCards);

/** Раздача B: козыри черви разбросаны так, чтобы проверить перебивание козыря партнёра. */
export const DEAL_B: Card[][] = [
  'QH 7H AS 10S KS QS 7D 8D',
  '9H 8H AD 10D KD QD JD 9D',
  'KH AH JS 9S 8S 7S AC 10C',
  'JH 10H KC QC JC 9C 8C 7C',
].map(parseCards);

export function bid(deal: DealState, seat: Seat, value: BidValue, strain: Strain): DealState {
  return applyAction(deal, { type: 'bid', seat, value, strain });
}

export function pass(deal: DealState, seat: Seat): DealState {
  return applyAction(deal, { type: 'pass', seat });
}

export function play(deal: DealState, seat: Seat, id: string): DealState {
  return applyAction(deal, { type: 'play', seat, card: parseCard(id) });
}

/** Первый игрок заказывает 8 в масти `strain`, остальные пасуют — начинается розыгрыш. */
export function startPlay(hands: Card[][], strain: Strain, dealer: Seat): DealState {
  let deal = dealFromHands(dealer, hands);
  const [first, ...others] = seatsFrom(deal.firstPlayer);
  deal = bid(deal, first, 8, strain);
  for (const seat of others) deal = pass(deal, seat);
  deal = pass(deal, first); // отказ от «добавить заказ»
  return deal;
}

/** Допустимые карты игрока в виде отсортированных строк. */
/** Какими картами можно пойти (если сначала надо решить про объявление — после решения). */
export function legalIds(deal: DealState, seat: Seat): string[] {
  const deciding = legalActions(deal, seat).some((a) => a.type === 'declare');
  const ready = deciding ? applyAction(deal, { type: 'declare', seat, declare: true }) : deal;
  return legalActions(ready, seat)
    .flatMap((a) => (a.type === 'play' ? [cardId(a.card)] : []))
    .sort();
}

export function ids(cards: string): string[] {
  return cards.split(' ').sort();
}
