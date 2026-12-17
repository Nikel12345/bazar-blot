import { describe, expect, it } from 'vitest';
import { IllegalActionError, applyAction, dealFromHands, legalActions, type DealState } from '../src';
import { DEAL_A, bid, pass } from './helpers';

const fresh = (): DealState => dealFromHands(3, DEAL_A); // первым торгуется место 0

describe('торг', () => {
  it('начинает игрок после сдающего; доступны пас и заявки 8…99 и капут в 5 видах', () => {
    const deal = fresh();
    expect(deal.turn).toBe(0);
    expect(legalActions(deal, 0)).toHaveLength(1 + (92 + 1) * 5);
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

  it('после трёх пасов заказавший может «добавить заказ», и так каждый раз', () => {
    let deal = bid(fresh(), 0, 8, 'H');
    deal = pass(pass(pass(deal, 1), 2), 3);
    expect(deal.phase).toBe('bidding');
    expect(deal.turn).toBe(0);
    expect(deal.bidding.addOffer).toEqual([0]);
    expect(legalActions(deal, 2).some((a) => a.type === 'bid')).toBe(false);

    deal = bid(deal, 0, 9, 'H'); // поднял — торг идёт дальше по кругу
    expect(deal.bidding.addOffer).toBeNull();
    expect(deal.turn).toBe(1);

    deal = bid(deal, 1, 10, 'S'); // соперник перебивает
    deal = pass(pass(pass(deal, 2), 3), 0);
    expect(deal.bidding.addOffer).toEqual([1]); // теперь предложение у нового заказавшего
    deal = bid(deal, 1, 11, 'S');
    deal = pass(pass(pass(deal, 2), 3), 0);
    expect(deal.bidding.addOffer).toEqual([1]); // и снова

    deal = pass(deal, 1);
    expect(deal.phase).toBe('playing');
    expect(deal.contract).toMatchObject({ declarer: 1, value: 11, strain: 'S' });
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

  it('по окончании торга известен блот, а комбинации считаются после первой взятки', () => {
    let deal = bid(fresh(), 0, 8, 'H');
    deal = pass(pass(pass(deal, 1), 2), 3);
    deal = pass(deal, 0);
    expect(deal.phase).toBe('playing');
    expect(deal.declarations).toBeNull();
    expect(deal.blotSeat).toBe(2);
    expect(deal.turn).toBe(0);
  });
});
