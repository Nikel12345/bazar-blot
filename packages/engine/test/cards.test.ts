import { describe, expect, it } from 'vitest';
import { STRAINS, cardId, cardPoints, cardPower, createDeck, parseCard, parseCards } from '../src';

describe('колода и очки карт', () => {
  it('в колоде 32 разные карты', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(32);
    expect(new Set(deck.map(cardId)).size).toBe(32);
  });

  it.each(STRAINS)('в игре %s карты дают 152 очка', (strain) => {
    const total = createDeck().reduce((sum, card) => sum + cardPoints(card, strain), 0);
    expect(total).toBe(152);
  });

  it('очки козырей, простых карт и бескозырки', () => {
    expect(cardPoints(parseCard('JH'), 'H')).toBe(20);
    expect(cardPoints(parseCard('9H'), 'H')).toBe(14);
    expect(cardPoints(parseCard('JS'), 'H')).toBe(2);
    expect(cardPoints(parseCard('AS'), 'H')).toBe(11);
    expect(cardPoints(parseCard('AS'), 'NT')).toBe(19);
  });

  it('старшинство: в козыре В > 9 > Т > 10 > К > Д > 8 > 7', () => {
    const order = parseCards('JH 9H AH 10H KH QH 8H 7H');
    const powers = order.map((c) => cardPower(c, 'H'));
    expect(powers).toEqual([...powers].sort((a, b) => b - a));
  });

  it('старшинство: в простой масти Т > 10 > К > Д > В > 9 > 8 > 7', () => {
    const order = parseCards('AS 10S KS QS JS 9S 8S 7S');
    for (const strain of ['H', 'NT'] as const) {
      const powers = order.map((c) => cardPower(c, strain));
      expect(powers).toEqual([...powers].sort((a, b) => b - a));
    }
  });

  it('разбор записи карты', () => {
    expect(parseCard('10H')).toEqual({ rank: '10', suit: 'H' });
    expect(() => parseCard('1X')).toThrow();
  });
});
