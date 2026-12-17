import { describe, expect, it } from 'vitest';
import { roundPoints, scoreDeal, type Contract, type DealTally } from '../src';

function contract(overrides: Partial<Contract> = {}): Contract {
  return { declarer: 0, team: 0, value: 13, strain: 'H', contra: false, recontra: false, ...overrides };
}

function tally(overrides: Partial<DealTally> = {}): DealTally {
  return {
    contract: contract(),
    cardPoints: [113, 49],
    tricksWon: [5, 3],
    comboPoints: [20, 0],
    blotPoints: [20, 0],
    ...overrides,
  };
}

describe('округление очков в балы', () => {
  it.each([
    [123, 12], // пример из правил
    [126, 13], // пример из правил
    [125, 12], // ровно половина — вниз
    [162, 16],
    [49, 5],
    [0, 0],
    [5, 0],
    [6, 1],
  ])('%i очков → %i балов', (points, balls) => {
    expect(roundPoints(points)).toBe(balls);
  });
});

describe('подсчёт раздачи — примеры из правил', () => {
  it('заказ 130, взяли 113 + терз + блот = 153 → 15 + 13', () => {
    const result = scoreDeal(tally());
    expect(result.made).toBe(true);
    expect(result.totalPoints[0]).toBe(153);
    expect(result.score).toEqual([15 + 13, 5]);
  });

  it('заказ 130, взяли 89 + терз + блот = 129 → противнику 16 + 13 + 4 = 33', () => {
    const result = scoreDeal(tally({ cardPoints: [89, 73] }));
    expect(result.made).toBe(false);
    expect(result.score).toEqual([0, 33]);
  });

  it('ровно столько, сколько заказали, — заказ выполнен', () => {
    const result = scoreDeal(tally({ cardPoints: [90, 72] }));
    expect(result.totalPoints[0]).toBe(130);
    expect(result.made).toBe(true);
  });
});

describe('множители', () => {
  it('контр удваивает заказ; выполнивший заказ с контром забирает всё', () => {
    expect(scoreDeal(tally({ contract: contract({ contra: true }) })).score).toEqual([16 + 4 + 26, 0]);
    expect(scoreDeal(tally({ contract: contract({ contra: true }), cardPoints: [89, 73] })).score).toEqual([0, 16 + 4 + 26]);
  });

  it('с контром заказавшим идут и комбинации защитников, а капут не даёт 25', () => {
    const result = scoreDeal(
      tally({
        contract: contract({ value: 9, strain: 'S', contra: true }),
        cardPoints: [162, 0],
        tricksWon: [8, 0],
        comboPoints: [0, 100],
        blotPoints: [0, 0],
      }),
    );
    expect(result.score).toEqual([16 + 10 + 18, 0]);
  });

  it('реконтр — заказ ×4', () => {
    const result = scoreDeal(tally({ contract: contract({ contra: true, recontra: true }) }));
    expect(result.multiplier).toBe(4);
    expect(result.score).toEqual([16 + 4 + 52, 0]);
  });

  it('бескозырная — заказ ×2, с контром ×4', () => {
    const noTrump = tally({
      contract: contract({ value: 10, strain: 'NT' }),
      cardPoints: [120, 42],
      comboPoints: [0, 0],
      blotPoints: [0, 0],
    });
    expect(scoreDeal(noTrump).score).toEqual([12 + 20, 4]);
    const withContra = { ...noTrump, contract: contract({ value: 10, strain: 'NT', contra: true }) };
    expect(scoreDeal(withContra).score).toEqual([16 + 40, 0]);
  });
});

describe('капут', () => {
  const capot = contract({ value: 'capot' });
  const noBonus = { comboPoints: [0, 0] as [number, number], blotPoints: [0, 0] as [number, number] };

  it('заявленный капут выполнен: 25 за карты + 25 за заказ', () => {
    const result = scoreDeal(tally({ contract: capot, cardPoints: [162, 0], tricksWon: [8, 0], ...noBonus }));
    expect(result.made).toBe(true);
    expect(result.capotTeam).toBe(0);
    expect(result.score).toEqual([50, 0]);
  });

  it('заявленный капут не выполнен: защитникам 16 + 25', () => {
    const result = scoreDeal(tally({ contract: capot, cardPoints: [140, 22], tricksWon: [7, 1], ...noBonus }));
    expect(result.made).toBe(false);
    expect(result.score).toEqual([0, 41]);
  });

  it('незаявленный капут: за карты 25 вместо 16', () => {
    const result = scoreDeal(
      tally({ contract: contract({ value: 8 }), cardPoints: [162, 0], tricksWon: [8, 0], ...noBonus }),
    );
    expect(result.score).toEqual([25 + 8, 0]);
  });
});

describe('строки итогов раунда', () => {
  it('выполнен: у каждой команды свои карты, у заказавших ещё ставка и бонусы', () => {
    const { lines } = scoreDeal(tally());
    expect(lines).toEqual([
      { cards: 11, contract: 13, combos: 2, blot: 2 },
      { cards: 5, contract: 0, combos: 0, blot: 0 },
    ]);
  });

  it('провален: всё у защитников, у заказавших пусто', () => {
    const { lines } = scoreDeal(tally({ cardPoints: [89, 73] }));
    expect(lines).toEqual([
      { cards: 0, contract: 0, combos: 0, blot: 0 },
      { cards: 16, contract: 13, combos: 2, blot: 2 },
    ]);
  });
});
