import { expect, it } from 'vitest';
import { cardId, parseCards } from '@blot/engine';
import { sortHand } from '../src/game/viewHelpers';

const sorted = (hand: string) => sortHand(parseCards(hand)).map(cardId).join(' ');

it('рука: пики, бубны, трефы, черви, в масти от младшей к старшей', () => {
  expect(sorted('AH 7H JC 10D AD KD 9S 8S')).toBe('8S 9S 10D KD AD JC 7H AH');
});

it('числовые карты младше картинок, козырь раскладывается так же', () => {
  expect(sorted('JH AH 9H 7H JS AS 9S 10S')).toBe('9S 10S JS AS 7H 9H JH AH');
});
