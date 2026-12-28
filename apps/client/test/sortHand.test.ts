import { expect, it } from 'vitest';
import { cardId, parseCards } from '@blot/engine';
import { sortHand } from '../src/game/viewHelpers';

const sorted = (hand: string, strain: Parameters<typeof sortHand>[1]) =>
  sortHand(parseCards(hand), strain).map(cardId).join(' ');

it('рука: пики, бубны, трефы, черви, в масти от младшей к старшей', () => {
  expect(sorted('AH 7H JC 10D AD KD 9S 8S', null)).toBe('8S 9S KD 10D AD JC 7H AH');
});

it('козырь раскладывается по козырному старшинству', () => {
  expect(sorted('JH AH 9H 7H JS AS 9S 10S', 'H')).toBe('9S JS 10S AS 7H AH 9H JH');
});
