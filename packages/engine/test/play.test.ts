import { describe, expect, it } from 'vitest';
import {
  IllegalActionError,
  applyAction,
  cardId,
  getPlayerView,
  legalActions,
  legalCards,
  parseCard,
  parseCards,
  type Seat,
} from '../src';
import { DEAL_A, DEAL_B, ids, legalIds, play, startPlay } from './helpers';

describe('правила хода (козырь — черви)', () => {
  it('нет масти, взятку берёт соперник — обязан козырять', () => {
    let deal = startPlay(DEAL_A, 'H', 3); // первым ходит место 0
    deal = play(deal, 0, 'AS');
    expect(legalIds(deal, 1)).toEqual(ids('10H AH'));
  });

  it('в масть ходить обязательно', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    deal = play(deal, 0, 'AS');
    deal = play(deal, 1, '10H');
    expect(legalIds(deal, 2)).toEqual(ids('7S 8S 9S JS'));
  });

  it('нет масти, взятку берёт партнёр козырем — можно любую карту', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    deal = play(deal, 0, 'AS');
    deal = play(deal, 1, '10H');
    deal = play(deal, 2, '7S');
    expect(legalIds(deal, 3)).toHaveLength(8);
    deal = play(deal, 3, '7C');
    expect(deal.tricks[0].winner).toBe(1);
    expect(deal.turn).toBe(1);
  });

  it('нет масти, взятку берёт партнёр простой картой — можно любую карту', () => {
    let deal = startPlay(DEAL_A, 'H', 1); // первым ходит место 2
    deal = play(deal, 2, 'AC');
    expect(legalIds(deal, 3)).toEqual(ids('7C 8C 9C JC QC KC'));
    deal = play(deal, 3, '7C');
    expect(legalIds(deal, 0)).toHaveLength(8);
    deal = play(deal, 0, '7D');
    expect(legalIds(deal, 1)).toEqual(ids('10H AH'));
  });

  it('нечем перебить козырь соперника — козырять не обязательно, можно любую карту', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    deal = play(deal, 0, 'AS');
    deal = play(deal, 1, '10H');
    deal = play(deal, 2, '7S');
    deal = play(deal, 3, '7C');
    deal = play(deal, 1, 'AD');
    expect(legalIds(deal, 2)).toEqual(ids('KH QH'));
    deal = play(deal, 2, 'KH');
    expect(legalIds(deal, 3)).toEqual(ids('7H 8H 8C 9C JC QC KC'));
  });

  it('соперник пошёл с бубны, партнёр козырнул, соперник перебил', () => {
    const trick = (['KD', 'QH', 'AH'] as const).map((id, i) => ({ seat: (i + 1) as Seat, card: parseCard(id) }));
    const legal = (hand: string) => legalCards(parseCards(hand), trick, 'H', 0).map(cardId).sort();
    expect(legal('7H 10H AS 7C')).toEqual(ids('7H 10H AS 7C')); // мои козыри младше туза
    expect(legal('7H 9H AS 7C')).toEqual(['9H']); // девятка старше — обязан перебить
    expect(legal('7D 9H AS 7C')).toEqual(['7D']); // бубна есть — в масть
  });

  it('при ходе с козыря нужно перебить старший козырь, даже партнёра', () => {
    let deal = startPlay(DEAL_B, 'H', 3);
    deal = play(deal, 0, '7H');
    expect(legalIds(deal, 1)).toEqual(ids('8H 9H'));
    deal = play(deal, 1, '9H');
    expect(legalIds(deal, 2)).toEqual(ids('AH KH')); // перебить девятку нечем
    deal = play(deal, 2, 'AH');
    expect(legalIds(deal, 3)).toEqual(['JH']); // партнёр берёт девяткой, но валет обязателен
  });

  it('в бескозырной игре без масти можно любую карту', () => {
    let deal = startPlay(DEAL_A, 'NT', 3);
    deal = play(deal, 0, 'AS');
    expect(legalIds(deal, 1)).toHaveLength(8);
  });

  it('недопустимый ход и ход не в очередь отклоняются', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    expect(() => play(deal, 1, 'AH')).toThrow(IllegalActionError);
    deal = play(deal, 0, 'AS');
    expect(() => play(deal, 1, 'AD')).toThrow(IllegalActionError);
    expect(() => applyAction(deal, { type: 'play', seat: 1, card: parseCard('7S') })).toThrow(IllegalActionError);
  });
});

describe('блот и реблот', () => {
  it('объявляются при ходе дамой и королём козыря', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    expect(deal.blotSeat).toBe(2);
    deal = play(deal, 0, 'AS');
    deal = play(deal, 1, '10H');
    deal = play(deal, 2, '7S');
    deal = play(deal, 3, '7C');
    deal = play(deal, 1, 'AD');
    deal = play(deal, 2, 'KH');
    expect(deal.tricks[1].cards[1].announce).toBe('blot');
    deal = play(deal, 3, '8H');
    deal = play(deal, 0, '7D');
    expect(deal.tricks[1].winner).toBe(2);
    deal = play(deal, 2, 'QH');
    expect(deal.tricks[2].cards[0].announce).toBe('reblot');
  });
});

describe('объявление комбинаций', () => {
  it('игрок с комбинацией сначала решает, объявлять ли её', () => {
    const deal = startPlay(DEAL_A, 'H', 3);
    expect(legalActions(deal, 0)).toEqual([
      { type: 'declare', seat: 0, declare: true },
      { type: 'declare', seat: 0, declare: false },
    ]);
    const decided = applyAction(deal, { type: 'declare', seat: 0, declare: true });
    expect(legalActions(decided, 0).every((a) => a.type === 'play')).toBe(true);
    expect(() => applyAction(decided, { type: 'declare', seat: 0, declare: false })).toThrow(IllegalActionError);
  });

  it('засчитываются только объявленные комбинации', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    deal = applyAction(deal, { type: 'declare', seat: 0, declare: true });
    deal = play(deal, 0, 'AS');
    deal = applyAction(deal, { type: 'declare', seat: 1, declare: false }); // «100» не объявлена
    deal = play(deal, 1, '10H');
    deal = applyAction(deal, { type: 'declare', seat: 2, declare: true });
    deal = play(deal, 2, '7S');
    deal = applyAction(deal, { type: 'declare', seat: 3, declare: false });
    deal = play(deal, 3, '7C');
    expect(deal.declarations?.winnerTeam).toBe(0);
    expect(deal.declarations?.points).toEqual([40, 0]); // терз места 0 и терз партнёра
    expect(getPlayerView(deal, 1).announcements.map((a) => a.seat)).toEqual([0, 2]);
  });

  it('ход без решения — комбинация объявляется', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    deal = play(deal, 0, 'AS');
    expect(deal.declared[0]).toBe(true);
  });

  it('после первой взятки объявлять уже нечего', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    for (const [seat, id] of [[0, 'AS'], [1, '10H'], [2, '7S'], [3, '7C']] as const) deal = play(deal, seat, id);
    expect(legalActions(deal, deal.turn!).every((a) => a.type === 'play')).toBe(true);
  });
});
