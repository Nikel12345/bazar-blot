import { expect, it } from 'vitest';
import { applyAction, getPlayerView, parseCard, parseCards, type DealState, type Seat } from '@blot/engine';
import { buildKnowledge, canHold } from '../src/knowledge';
import { forcedContract } from './sim';

function play(deal: DealState, cards: [Seat, string][]): DealState {
  return cards.reduce((d, [seat, id]) => applyAction(d, { type: 'play', seat, card: parseCard(id) }), deal);
}

it('не козырнул на старший козырь соперника — старших козырей нет, но младшие могут быть', () => {
  // Место 1 козыряет бубну места 0 тузом, у места 2 только младшие козыри — оно сбрасывает трефу.
  const over = [
    '7D 8D 9D JD QD KD 10D AD',
    'AH 9H 7S 8S 9S 10S JS QS',
    '7H 8H 7C 8C 9C 10C JC QC',
    'JH KH QH 10H AS KS KC AC',
  ].map(parseCards);
  let deal = forcedContract(over, 3, 0, 'H');
  deal = play(deal, [[0, '7D'], [1, 'AH'], [2, '7C']]);
  const k = buildKnowledge(getPlayerView(deal, 3));
  expect(canHold(k, 2, parseCard('8H'))).toBe(true);
  expect(canHold(k, 2, parseCard('9H'))).toBe(false);
});
