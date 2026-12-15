import { describe, expect, it } from 'vitest';
import { IllegalActionError, applyAction, dealFromHands, legalActions, type DealState } from '../src';
import { DEAL_A, bid, pass } from './helpers';

const fresh = (): DealState => dealFromHands(3, DEAL_A); // первым торгуется место 0

describe('торг', () => {
  it('начинает игрок после сдающего; доступны пас и заявки 8…16 и капут в 5 видах', () => {
    const deal = fresh();
    expect(deal.turn).toBe(0);
    expect(legalActions(deal, 0)).toHaveLength(1 + 10 * 5);
    expect(legalActions(deal, 1)).toEqual([]);
  });

  it('заявлять можно только в свой ход', () => {
    expect(() => bid(fresh(), 1, 8, 'S')).toThrow(IllegalActionError);
  });

  it('новая заявка должна быть выше по числу, масть не важна', () => {
    const deal = bid(fresh(), 0, 9, 'H');
    expect(() => bid(deal, 1, 9, 'NT')).toThrow(IllegalActionError);
    const next = bid(deal, 1, 10, 'S');
    expect(next.bidding.high).toEqual({ seat: 1, value: 10, strain: 'S' });
  });

  it('все четверо спасовали — пересдача', () => {
    let deal = fresh();
    for (const seat of [0, 1, 2, 3] as const) deal = pass(deal, seat);
    expect(deal.phase).toBe('redeal');
    expect(deal.turn).toBeNull();
  });

  it('контр — вне очереди и только соперниками заявившего; реконтр завершает торг', () => {
    let deal = bid(fresh(), 0, 9, 'H');
    expect(deal.turn).toBe(1);
    expect(legalActions(deal, 3).some((a) => a.type === 'contra')).toBe(true);
    expect(legalActions(deal, 2).some((a) => a.type === 'contra')).toBe(false);

    deal = applyAction(deal, { type: 'contra', seat: 3 });
    expect(deal.bidding.contra).toBe(3);
    expect(deal.turn).toBe(1);

    deal = applyAction(deal, { type: 'recontra', seat: 2 });
    expect(deal.phase).toBe('playing');
    expect(deal.contract).toMatchObject({ declarer: 0, value: 9, strain: 'H', contra: true, recontra: true });
  });

  it('более высокая заявка снимает контр', () => {
    let deal = bid(fresh(), 0, 9, 'H');
    deal = applyAction(deal, { type: 'contra', seat: 1 });
    deal = bid(deal, 1, 10, 'S');
    expect(deal.bidding.contra).toBeNull();
  });

  it('после трёх пасов команда-победитель один раз может «добавить заказ»', () => {
    let deal = bid(fresh(), 0, 8, 'H');
    deal = pass(pass(pass(deal, 1), 2), 3);
    expect(deal.phase).toBe('bidding');
    expect(deal.turn).toBe(0);
    expect(deal.bidding.addOffer).toEqual([0, 2]);

    deal = pass(deal, 0);
    expect(deal.turn).toBe(2);
    deal = bid(deal, 2, 9, 'H'); // партнёр поднимает
    expect(deal.turn).toBe(3);

    deal = bid(deal, 3, 10, 'S'); // соперник перебивает
    deal = pass(pass(pass(deal, 0), 1), 2);
    expect(deal.bidding.addOffer).toEqual([3, 1]); // теперь предложение у команды 1

    deal = pass(pass(deal, 3), 1);
    expect(deal.phase).toBe('playing');
    expect(deal.contract).toMatchObject({ declarer: 3, value: 10, strain: 'S' });
  });

  it('второго предложения «добавить заказ» той же команде нет', () => {
    let deal = bid(fresh(), 0, 8, 'H');
    deal = pass(pass(pass(deal, 1), 2), 3);
    deal = pass(deal, 0);
    deal = bid(deal, 2, 9, 'H');
    deal = pass(pass(pass(deal, 3), 0), 1);
    expect(deal.phase).toBe('playing');
    expect(deal.contract).toMatchObject({ declarer: 2, value: 9 });
  });

  it('после капута заявлять больше нельзя, «добавить заказ» не предлагается', () => {
    let deal = bid(fresh(), 0, 'capot', 'H');
    const actions = legalActions(deal, 1);
    expect(actions.some((a) => a.type === 'bid')).toBe(false);
    expect(actions.some((a) => a.type === 'contra')).toBe(true);
    deal = pass(pass(pass(deal, 1), 2), 3);
    expect(deal.phase).toBe('playing');
    expect(deal.contract?.value).toBe('capot');
  });

  it('по окончании торга считаются комбинации и блот', () => {
    let deal = bid(fresh(), 0, 8, 'H');
    deal = pass(pass(pass(deal, 1), 2), 3);
    deal = pass(pass(deal, 0), 2);
    expect(deal.declarations?.winnerSeat).toBe(1); // «100» в бубнах
    expect(deal.declarations?.points).toEqual([0, 140]); // 100 + два терза партнёра
    expect(deal.blotSeat).toBe(2);
    expect(deal.turn).toBe(0);
  });
});
