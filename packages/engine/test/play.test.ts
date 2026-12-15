import { describe, expect, it } from 'vitest';
import { IllegalActionError, applyAction, parseCard } from '../src';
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

  it('нечем перебить козырь соперника — кладётся любой козырь', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    deal = play(deal, 0, 'AS');
    deal = play(deal, 1, '10H');
    deal = play(deal, 2, '7S');
    deal = play(deal, 3, '7C');
    deal = play(deal, 1, 'AD');
    expect(legalIds(deal, 2)).toEqual(ids('KH QH'));
    deal = play(deal, 2, 'KH');
    expect(legalIds(deal, 3)).toEqual(ids('7H 8H'));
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
