import { describe, expect, it } from 'vitest';
import {
  findBlotSeat,
  findCombinations,
  findSequences,
  parseCards,
  resolveDeclarations,
  type Card,
  type Seat,
  type Strain,
} from '../src';

function kinds(cards: string, strain: Strain = 'S') {
  return findCombinations(parseCards(cards), strain).map((c) => `${c.kind}:${c.top}:${c.points}`);
}

function winner(hands: string[], strain: Strain, firstPlayer: Seat = 0) {
  const parsed: Card[][] = hands.map((h) => (h ? parseCards(h) : []));
  return resolveDeclarations(parsed, strain, firstPlayer);
}

describe('поиск комбинаций', () => {
  it('терз, 50, 100', () => {
    expect(kinds('QH KH AH')).toEqual(['terz:A:20']);
    expect(kinds('10C JC QC KC')).toEqual(['fifty:K:50']);
    expect(kinds('7H 8H 9H 10H JH')).toEqual(['hundred:J:100']);
  });

  it('6–8 карт подряд считаются как одна «100»', () => {
    expect(kinds('7H 8H 9H 10H JH QH KH AH')).toEqual(['hundred:A:100']);
  });

  it('два терза в одной масти', () => {
    expect(kinds('7D 8D 9D JD QD KD')).toEqual(['terz:9:20', 'terz:K:20']);
  });

  it('разрыв в масти не даёт последовательность', () => {
    expect(findSequences(parseCards('7H 8H 10H JH'))).toEqual([]);
  });

  it('каре в козырной игре: валеты 200, девятки 150, остальные 100', () => {
    expect(kinds('JH JS JD JC', 'H')).toEqual(['kare:J:200']);
    expect(kinds('9H 9S 9D 9C', 'H')).toEqual(['kare:9:150']);
    expect(kinds('AH AS AD AC', 'H')).toEqual(['kare:A:100']);
  });

  it('каре в бескозырной: тузы 190, девятки не считаются, валеты 100', () => {
    expect(kinds('AH AS AD AC', 'NT')).toEqual(['kare:A:190']);
    expect(kinds('9H 9S 9D 9C', 'NT')).toEqual([]);
    expect(kinds('JH JS JD JC', 'NT')).toEqual(['kare:J:100']);
  });

  it('каре семёрок и восьмёрок не считается', () => {
    expect(kinds('7H 7S 7D 7C')).toEqual([]);
    expect(kinds('8H 8S 8D 8C')).toEqual([]);
  });

  it('карта может быть и в каре, и в последовательности', () => {
    expect(kinds('QH QS QD QC JH KH', 'C')).toEqual(['kare:Q:100', 'terz:K:20']);
  });
});

describe('сравнение комбинаций', () => {
  it('терз с королём старше терза с десяткой', () => {
    expect(winner(['8H 9H 10H', 'JD QD KD', '', ''], 'S').winnerSeat).toBe(1);
  });

  it('при равных терзах выигрывает козырный', () => {
    expect(winner(['8H 9H 10H', '8S 9S 10S', '', ''], 'S').winnerSeat).toBe(1);
  });

  it('равные некозырные терзы — выигрывает объявленный раньше', () => {
    expect(winner(['8H 9H 10H', '8S 9S 10S', '', ''], 'C', 0).winnerSeat).toBe(0);
    expect(winner(['8H 9H 10H', '8S 9S 10S', '', ''], 'C', 1).winnerSeat).toBe(1);
  });

  it('«50» старше любого терза', () => {
    expect(winner(['QH KH AH', '7S 8S 9S 10S', '', ''], 'H').winnerSeat).toBe(1);
  });

  it('каре старше «100», хотя обе по 100 очков', () => {
    expect(winner(['7D 8D 9D 10D JD', 'QH QS QD QC', '', ''], 'C').winnerSeat).toBe(1);
  });

  it('каре десяток старше каре королей', () => {
    expect(winner(['KH KS KD KC', '10H 10S 10D 10C', '', ''], 'NT').winnerSeat).toBe(1);
  });

  it('засчитываются все комбинации команды-победителя, у другой — ничего', () => {
    const result = winner(['7H 8H 9H', '8D 9D 10D JD', 'JS QS KS', 'QC KC AC'], 'NT');
    expect(result.winnerTeam).toBe(1);
    expect(result.points).toEqual([0, 70]);
  });

  it('нет комбинаций ни у кого', () => {
    const result = winner(['7H 9H', '8D', '', ''], 'NT');
    expect(result.winnerTeam).toBeNull();
    expect(result.points).toEqual([0, 0]);
  });
});

describe('блот', () => {
  const hands = ['7H', '8H', 'KH QH', 'AS'].map(parseCards);

  it('дама и король козыря на одной руке', () => {
    expect(findBlotSeat(hands, 'H')).toBe(2);
  });

  it('не в козыре и в бескозырной блота нет', () => {
    expect(findBlotSeat(hands, 'S')).toBeNull();
    expect(findBlotSeat(hands, 'NT')).toBeNull();
  });
});
