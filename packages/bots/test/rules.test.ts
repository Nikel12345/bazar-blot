import { describe, expect, it } from 'vitest';
import {
  applyAction,
  cardId,
  createDeck,
  dealFromHands,
  getPlayerView,
  parseCards,
  type Action,
  type BidValue,
  type Call,
  type DealState,
  type Seat,
  type Strain,
} from '@blot/engine';
import { chooseAction, OPPONENT_RULES, type CloneRules } from '../src';
import { forcedContract } from './sim';

/** Раздача: заданные руки, остальные карты по порядку колоды раздаются тем, у кого руки не заданы. */
function deal(dealer: Seat, given: Partial<Record<Seat, string>>): DealState {
  const hands = [0, 1, 2, 3].map((s) => (given[s as Seat] ? parseCards(given[s as Seat]!) : []));
  const used = new Set(hands.flat().map(cardId));
  const rest = createDeck().filter((c) => !used.has(cardId(c)));
  for (const hand of hands) while (hand.length < 8) hand.push(rest.shift()!);
  return dealFromHands(dealer, hands);
}

type Step = [Seat, 'pass' | 'contra' | `${number}${Strain}`];

function calls(d: DealState, steps: Step[]): DealState {
  for (const [seat, call] of steps) {
    const [, value, strain] = /^(\d+)(.+)$/.exec(call) ?? [];
    const action: Call =
      call === 'pass' || call === 'contra'
        ? { type: call, seat }
        : { type: 'bid', seat, value: Number(value), strain: strain as Strain };
    d = applyAction(d, action);
  }
  return d;
}

function botCall(d: DealState, seat: Seat, rules: CloneRules = OPPONENT_RULES): Action | null {
  return chooseAction(getPlayerView(d, seat), rules);
}

function bid(value: BidValue, strain: Strain, seat: Seat = 0): Action {
  return { type: 'bid', seat, value, strain };
}

const without = (...numbers: number[]): CloneRules => new Set([...OPPONENT_RULES].filter((n) => !numbers.includes(n)));
const pass: Action = { type: 'pass', seat: 0 };

describe('торг по настройкам клона', () => {
  // Сдаёт 3 — первым торгуется место 0.
  it('10: с валетом открыть торг с 8 в этой масти', () => {
    const d = deal(3, { 0: 'JH 7S 8S 7D 8D 7C 8C KD' });
    expect(botCall(d, 0)).toEqual(bid(8, 'H'));
    expect(botCall(d, 0, without(10))).toEqual(pass);
  });

  it('1: без валета и девятки козырь не заказывать', () => {
    const d = deal(3, { 0: 'AS KS 8S AD KD 7C 8C QH' });
    expect(botCall(d, 0, without(4, 5))).toEqual(pass);
  });

  it('2: без валета и девятки заказать козырь при терзе с тузом', () => {
    const d = deal(3, { 0: 'QS KS AS 7D 8D 7C 8C 7H' });
    expect(botCall(d, 0)).toEqual(bid(8, 'S'));
    expect(botCall(d, 0, without(2))).toEqual(pass);
  });

  it('11, 12: валет, девятка и ещё козыри — заказ 9 или 10', () => {
    expect(botCall(deal(3, { 0: 'JH 9H 7H 7S 8S 7D 8D 7C' }), 0)).toEqual(bid(9, 'H'));
    expect(botCall(deal(3, { 0: 'JH 9H 7H 8H 7S 8S 7D 8D' }), 0)).toEqual(bid(10, 'H'));
  });

  it('4, 6: два туза — А8, три туза — А9', () => {
    expect(botCall(deal(3, { 0: 'AS 10S AD 7D 8D 7C 8C KH' }), 0)).toEqual(bid(8, 'NT'));
    expect(botCall(deal(3, { 0: 'AS AD AC 7D 8D 7C 8C KH' }), 0)).toEqual(bid(9, 'NT'));
  });

  it('5: голые два туза — не выше 10', () => {
    // Сдаёт 0: торгуются 1, 2, 3, 0. Соперник заказал 10 — на голых тузах 11 не заказываем.
    const d = calls(deal(0, { 0: 'AS AD 7D 8D 7C 8C KH QH' }), [[1, '10S'], [2, 'pass'], [3, 'pass']]);
    expect(botCall(d, 0, without(27))).toEqual(pass);
  });

  it('15: пример из правил — бубна 8, партнёр пика 9, у меня девятка пик и два туза: поднять на три', () => {
    const d = calls(deal(0, { 0: '9S AH AC 7D 8D 7H 8C 7C' }), [[1, '8D'], [2, '9S'], [3, 'pass']]);
    expect(botCall(d, 0)).toEqual(bid(12, 'S'));
  });

  it('14: без валета и девятки в масти партнёра на первом круге не поднимать', () => {
    const d = calls(deal(1, { 0: 'AS 10S KS QS 7D 8D 7C 8C' }), [[2, '8H'], [3, 'pass']]);
    expect(botCall(d, 0)).toEqual(pass);
  });

  it('7: партнёр заказал без козыря — поднять на число своих тузов', () => {
    const d = calls(deal(1, { 0: 'AS AD 7D 8D 7C 8C 7H 8H' }), [[2, '8NT'], [3, 'pass']]);
    expect(botCall(d, 0)).toEqual(bid(10, 'NT'));
  });

  it('17, 18: контр не ставить совсем или пока партнёр торгуется', () => {
    const hand = 'JH 9H AH 10H 7S 8S 7D 8D';
    const d = calls(deal(0, { 0: hand }), [[1, '8H'], [2, '9S'], [3, '10H']]);
    const contra = { type: 'contra', seat: 0 };
    expect(botCall(d, 0)).not.toEqual(contra);
    expect(botCall(d, 0, without(18))).toEqual(contra);
    expect(botCall(d, 0, new Set([...without(18), 17]))).not.toEqual(contra);
  });
});

/** Розыгрыш ботами до момента, когда ходить месту `seat` в `trick`-й взятке с `cards` картами на столе. */
function playUntil(d: DealState, trick: number, cards: number, rules: CloneRules = OPPONENT_RULES): DealState {
  while (d.tricks.length - 1 < trick || d.tricks[trick].cards.length < cards) {
    d = applyAction(d, chooseAction(getPlayerView(d, d.turn!), rules)!);
  }
  return d;
}

function playedCard(d: DealState, seat: Seat, rules: CloneRules = OPPONENT_RULES): string {
  let action = chooseAction(getPlayerView(d, seat), rules);
  // Сначала бот решает про объявление комбинации, потом выбирает карту.
  if (action?.type === 'declare') action = chooseAction(getPlayerView(applyAction(d, action), seat), rules);
  return action?.type === 'play' ? cardId(action.card) : '';
}

describe('розыгрыш по настройкам клона', () => {
  const hands = (list: string[]) => list.map(parseCards);

  it('19, 20: на первый козырь партнёр сбрасывает обратную масть, заказчик потом ходит в неё', () => {
    const d = forcedContract(
      hands([
        'JH 9H AH 10H 7C 8C 8D 9D',
        'KH 8H JS QS KS 10C JC 10D',
        'AC 9C 7S 8S 10S QD KD 7D',
        'QH 7H AS 9S QC KC JD AD',
      ]),
      3,
      0,
      'H',
    );
    // У партнёра туз треф — на первый козырь он сбрасывает пику (обратную масть).
    const first = playUntil(d, 0, 2);
    expect(playedCard(first, 2)).toBe('7S');
    // Козыри у соперников кончились — заказчик ходит в трефы.
    const third = playUntil(d, 2, 0);
    expect(third.turn).toBe(0);
    expect(playedCard(third, 0)).toBe('7C');
  });

  it('35: козырь у противников — на туза партнёра положить десятку', () => {
    const d = forcedContract(
      hands([
        '10D 7D 7S 8S 7C 8C 9C 10C',
        'JS 9S AS 10S KS QS 7H 8H',
        'AD 8D QH KH AH 10H JH 9H',
        'KD QD JD 9D AC KC QC JC',
      ]),
      1,
      3,
      'S',
    );
    let t = applyAction(d, { type: 'play', seat: 2, card: { suit: 'D', rank: 'A' } });
    t = applyAction(t, { type: 'play', seat: 3, card: { suit: 'D', rank: '9' } });
    expect(playedCard(t, 0)).toBe('10D');
    expect(playedCard(t, 0, without(35))).toBe('7D');
  });

  it('33: козырь у противников, ход мой — ходить с масти из одной карты', () => {
    const d = forcedContract(
      hands([
        '7S 7H 8H KD QD 8D AC 10C',
        'JH 9H AH 10H KH QH AS 10S',
        'KS QS JS 9S 8S AD 10D JD',
        '9D 7D KC QC JC 9C 8C 7C',
      ]),
      3,
      1,
      'H',
    );
    expect(playedCard(d, 0)).toBe('7S');
    expect(playedCard(d, 0, without(33))).toBe('AC');
  });

  it('8, 9: без козыря у противников — с туза, без туза — с короля при десятке', () => {
    const withAce = forcedContract(
      hands([
        'AD 10D 7S 8S 7C 8C 9H 8D',
        'AS 10S KS QS AH 10H KH QH',
        'JS 9S JH 7H KD QD JD 9D',
        'AC 10C KC QC JC 9C 8H 7D',
      ]),
      3,
      1,
      'NT',
    );
    expect(playedCard(withAce, 0)).toBe('AD');
    const withKing = forcedContract(
      hands([
        'KS 10S 7S QD 8D 7C 8C 9H',
        'AS QS AH 10H KH QH AD 10D',
        'JS 9S 8S JH 7H KD JD 9D',
        'AC 10C KC QC JC 9C 8H 7D',
      ]),
      3,
      1,
      'NT',
    );
    expect(playedCard(withKing, 0)).toBe('KS');
  });
});
