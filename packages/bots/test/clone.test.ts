import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createRng,
  dealFromHands,
  getPlayerView,
  parseCards,
  type Action,
  type BidValue,
  type Card,
  type DealState,
  type Seat,
  type Strain,
} from '@blot/engine';
import { DEFAULT_RULES, OPPONENT_RULES, chooseAction, type CloneRules } from '../src';
import { trumpCeiling } from '../src/handCombos';
import { env, forcedContract, randomHands } from './sim';

const without = (...off: number[]): CloneRules => new Set([...DEFAULT_RULES].filter((n) => !off.includes(n)));
const pass: Action = { type: 'pass', seat: 0 };
const bid = (value: BidValue, strain: Strain): Action => ({ type: 'bid', seat: 0, value, strain });

/** Рука места 0 и торг до его слова; чужие карты в торге не видны, поэтому раздаём остаток как придётся. */
function answer(hand: string, before: ('pass' | `${number}${Strain}`)[], rules = DEFAULT_RULES): Action | null {
  const mine = parseCards(hand);
  const rest = parseCards(
    ['S', 'H', 'D', 'C'].flatMap((s) => ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'].map((r) => r + s)).join(' '),
  ).filter((c) => !mine.some((m) => m.suit === c.suit && m.rank === c.rank));
  const dealer = ((3 - before.length + 8) % 4) as Seat;
  let deal = dealFromHands(dealer, [mine, rest.slice(0, 8), rest.slice(8, 16), rest.slice(16)]);
  for (const call of before) {
    const [, value, strain] = /^(\d+)(.+)$/.exec(call) ?? [];
    const seat = deal.turn!;
    deal = applyAction(deal, call === 'pass' ? { type: 'pass', seat } : { type: 'bid', seat, value: Number(value), strain: strain as Strain });
  }
  return chooseAction(getPlayerView(deal, 0), rules);
}

describe('новая инструкция: торг', () => {
  it('43: 8 — только по комбинации, одного валета мало', () => {
    expect(answer('JH 7S 8S 7D 8D 7C 8C KD', [])).toEqual(pass);
    expect(answer('JH 7S 8S 7D 8D 7C 8C KD', [], without(43))).toEqual(bid(8, 'H'));
    expect(answer('JH 7H 8H AS 7D 8D 7C 8C', [])).toEqual(bid(8, 'H')); // СВ и туз
    expect(answer('JH 7H 8H QH 7D 8D 7C 8C', [])).toEqual(bid(8, 'H')); // КВ
    expect(answer('9H 7H 8H AS 10S 8D 7C 8C', [])).toEqual(bid(8, 'H')); // С9, туз и десятка
    expect(answer('9H 7H 8H AS 7S 8D 7C 8C', [])).toEqual(pass);
    expect(answer('9H 7H 8H QH AS 8D 7C 8C', [])).toEqual(bid(8, 'H')); // К9 и туз
  });

  it('44: 9 с валетом и девяткой, 10 — ещё с козырным тузом или шестью козырями', () => {
    expect(answer('JH 9H 7H 8H 7S 8S 7D 8D', [])).toEqual(bid(9, 'H'));
    expect(answer('JH 9H AH 8H 7S 8S 7D 8D', [])).toEqual(bid(10, 'H'));
    expect(answer('JH 9H 7H 8H QH 10H 7D 8D', [])).toEqual(bid(10, 'H'));
  });

  it('43, 44: из нескольких комбинаций — самая высокая, и она важнее терза с тузом', () => {
    expect(answer('JS 7D AS AH AC KS 8S 10D', [])).toEqual(bid(9, 'NT')); // три туза, а не КВ
    expect(answer('AS KS QS AH 7D 8D 7C 8H', [])).toEqual(bid(8, 'NT')); // два туза, а не Т-К-Д
    expect(answer('AS KS QS 9H 7D 8D 7C 8H', [])).toEqual(bid(8, 'S')); // без комбинации действует п. 2
  });

  it('51: каре с К9В — заказ по комбинации', () => {
    expect(answer('KS JS 9S AS KH KD KC 7D', [])).toEqual(bid(10, 'S'));
    expect(answer('9S JS 7S 8S 9H 9D 9C 7D', [])).toEqual(bid(9, 'S'));
    expect(answer('KS JS 9S AS KH KD KC 7D', ['8H'])).toEqual(bid(10, 'S'));
  });

  it('45: на заказ соперника 10 — плюс один или два по комбинации', () => {
    expect(answer('JH QH 7H 8H AS 8S 7D 8D', ['10D'])).toEqual(bid(11, 'H'));
    expect(answer('JH 9H 7H 8H AS 8S 7D 8D', ['10D'])).toEqual(bid(12, 'H'));
    expect(answer('AS AH AC 7H 8H 8S 7D 8D', ['10D'])).toEqual(bid(12, 'NT'));
    expect(answer('JH QH 7H 8H KS 8S 7D 8D', ['10D'])).toEqual(pass);
  });

  it('46: примеры из инструкции — игрок 8, соперник 10 или 11', () => {
    expect(answer('9S 7S AH AC 7D 8D 7H 8C', ['8S', '10D'])).toEqual(bid(13, 'S'));
    expect(answer('9S AH AC 7D 8D 7H 8C 7C', ['8S', '11D'])).toEqual(bid(12, 'S')); // голая девятка
  });

  it('47: игрок поднял ставку на две — клон добавляет по числу тузов', () => {
    expect(answer('AH KC 7C 7D 8D 7H 8C 7S', ['8D', '10S', '12D'])).toEqual(bid(13, 'S'));
    expect(answer('QH KC 7C 7D 8D 7H 8C 7S', ['8D', '10S', '12D'])).toEqual(pass);
    expect(answer('JS 8H 8S 8D KS 10H 7H 7S', ['8D', '10S', '12D'])).toEqual(pass); // КВ в масти игрока, тузов нет
  });

  it('48: игрок без козыря — на число тузов, на А9 — на число своих взяток', () => {
    expect(answer('AS AH 7D 8D 7C 8C 7H 8S', ['8NT', '10D'])).toEqual(bid(12, 'NT'));
    expect(answer('AS 10S KS 8D 7C 8C 7H 8H', ['9NT', 'pass'])).toEqual(bid(12, 'NT'));
  });

  it('50: пределы торга', () => {
    const ceiling = (cards: string, ace = false) => trumpCeiling(parseCards(cards), 'H', ace);
    expect(ceiling('JH 9H 7H 8S KS 7D 8D QC')).toBe(13);
    expect(ceiling('8H 9H 10H JH KS 7D 8D QC')).toBe(14);
    expect(ceiling('8H 9H 10H JH KS 7D 8D QC', true)).toBe(15);
    expect(ceiling('7H 8H 9H 10H KS 7D 8D QC')).toBe(12);
    expect(ceiling('7H 8H 9H 10H KS 7D 8D QC', true)).toBe(14);
    expect(ceiling('10H JH QH KH KS 7D 8D QC')).toBe(16);
    expect(ceiling('10H JH QH KH KS 7D 8D QC', true)).toBe(18);
    // Без предела поддержка довела бы до 14.
    expect(answer('9S 7S AH AC 7D 8D 7H 8C', ['8S', '11D'])).toEqual(bid(13, 'S'));
    expect(answer('9S 7S AH AC 7D 8D 7H 8C', ['8S', '11D'], without(50))).toEqual(bid(14, 'S'));
  });

  it('53: ход клона, туз и десятка из шести карт — А8', () => {
    expect(answer('AS 10S JS 9S 8S 7S 7D 8C', [], without(43, 44))).not.toEqual(pass);
    expect(answer('AS 10S KS QS 8S 7S 7D 8C', [], without(2))).toEqual(bid(8, 'NT'));
  });

  it('54: контр — после паса игрока и не на 10 и ниже', () => {
    const hand = 'JH 9H AH 10H AS AD 7D 8D';
    const contra = { type: 'contra', seat: 0 };
    expect(answer(hand, ['pass', '13H'])).toEqual(contra);
    expect(answer(hand, ['8S', '13H'])).not.toEqual(contra);
    expect(answer(hand, ['pass', '10H'])).not.toEqual(contra);
  });
});

function lead(deal: DealState, rules = DEFAULT_RULES): string {
  const seat = deal.turn!;
  let action = chooseAction(getPlayerView(deal, seat), rules);
  if (action?.type === 'declare') action = chooseAction(getPlayerView(applyAction(deal, action), seat), rules);
  return action?.type === 'play' ? action.card.rank + action.card.suit : '';
}

/** Рука места 0, остальные карты раздаются по порядку. */
function table(hand: string): Card[][] {
  const mine = parseCards(hand);
  const rest = randomHands(createRng(5)).flat().filter((c) => !mine.some((m) => m.suit === c.suit && m.rank === c.rank));
  return [mine, rest.slice(0, 8), rest.slice(8, 16), rest.slice(16)];
}

describe('новая инструкция: первый ход', () => {
  // Сдаёт 3 — ходит место 0.
  const own = (hand: string, strain: Strain, value = 8) => forcedContract(table(hand), 3, 0, strain, value);

  it('55: слабый козырь — туз, а не козырь; К9 — дама; КВ — валет', () => {
    expect(lead(own('JH 7H 8H AS 7S 8D 7C 8C', 'H'))).toBe('AS');
    expect(lead(own('9H 7H QH KH AS 8D 7C 8C', 'H'))).toBe('QH');
    expect(lead(own('JH 7H QH KH 9S 8D 7C 8C', 'H'))).toBe('JH');
  });

  it('56: игрок поддержал — козырь с десятки, при поддержке на две — с валета', () => {
    const supported = (value: number) => {
      let d = dealFromHands(3, table('JH 7H 10H AS 7S 8D 7C 8C'));
      d = applyAction(d, { type: 'bid', seat: 0, value: 8, strain: 'H' });
      d = applyAction(d, { type: 'pass', seat: 1 });
      d = applyAction(d, { type: 'bid', seat: 2, value, strain: 'H' });
      while (d.phase === 'bidding') d = applyAction(d, { type: 'pass', seat: d.turn! });
      return d;
    };
    expect(lead(supported(9))).toBe('10H');
    expect(lead(supported(10))).toBe('JH');
  });

  it('57, 58: без козыря длинную масть забирать, без неё — не с туза, а с короля', () => {
    expect(lead(own('AS 10S KS 7S AD 8D 7C 8C', 'NT'))).toBe('AD');
    expect(lead(own('AS 7S AD 8D KC 8C 7H 8H', 'NT'))).toBe('KC');
  });

  it('65: козырь у соперника слева — зайти в козырь, а при одиночной карте и двух козырях — с неё', () => {
    const theirs = (hand: string) => forcedContract(table(hand), 3, 1, 'H');
    expect(lead(theirs('7H 8H 7S KS 8D QD 7C KC'))).toBe('7H');
    expect(lead(theirs('7H 8H 7S KS 8D QD KD 7C'))).toBe('7C');
  });
});

describe('новая инструкция: запреты до конца раздачи', () => {
  /** Доигрывает раздачи клонами и отдаёт каждый их ход. */
  const eachPlay = (n: number, look: (view: ReturnType<typeof getPlayerView>, card: Card) => void) => {
    const rng = createRng(31);
    for (let i = 0; i < n; i++) {
      let deal = forcedContract(randomHands(rng), (i % 4) as Seat, 0, (['S', 'H', 'D', 'C'] as const)[i % 4], 9);
      while (deal.phase === 'playing') {
        const seat = deal.turn!;
        const view = getPlayerView(deal, seat);
        const action = chooseAction(view, DEFAULT_RULES)!;
        if (action.type === 'play') look(view, action.card);
        deal = applyAction(deal, action);
      }
    }
  };

  it('59, 60, 63: голый туз, сброшенная масть, десятки', { timeout: 60_000 }, () => {
    let checked = 0;
    eachPlay(60, (view, card) => {
      const trump = view.contract!.strain;
      const trick = view.tricks.at(-1)!.cards;
      const plain = view.hand.filter((c) => c.suit !== trump);
      if (view.seat === 2 && trick.length > 0 && trick[0].card.suit !== card.suit && card.suit !== trump) {
        // Обратная масть к тузу на первый козырь — единственный случай, когда десятка может уйти.
        const firstTrump = trick[0].card.suit === trump && view.tricks.slice(0, -1).every((t) => t.cards[0].card.suit !== trump);
        if (!firstTrump && plain.some((c) => c.rank !== '10' && c.rank !== 'A')) {
          checked++;
          expect(card.rank).not.toBe('10');
        }
      }
      if (view.seat !== 0 || trick.length > 0 || (view.shownCombos ?? []).some((s) => s.seat === 2)) return;
      const discard = view.tricks
        .filter((t) => t.leader === 0 && t.cards[0]?.card.suit === trump)
        .map((t) => t.cards.find((p) => p.seat === 2)!.card)
        .find((c) => c.suit !== trump);
      if (discard && discard.rank !== 'A' && view.hand.some((c) => c.suit !== discard.suit)) {
        checked++;
        expect(card.suit).not.toBe(discard.suit);
      } else if (!discard && card.rank === 'A' && card.suit !== trump) {
        checked++;
        const bare = (c: Card) => c.rank === 'A' && c.suit !== trump && view.hand.filter((h) => h.suit === c.suit).length === 1;
        expect(bare(card) && view.hand.some((c) => !bare(c))).toBe(false);
      }
    });
    expect(checked).toBeGreaterThan(30);
  });
});

function play(hands: Card[][], dealer: Seat, rules: CloneRules[]): DealState {
  let deal = dealFromHands(dealer, hands);
  while (deal.phase === 'bidding' || deal.phase === 'playing') {
    deal = applyAction(deal, chooseAction(getPlayerView(deal, deal.turn!), rules[deal.turn!])!);
  }
  return deal;
}

it('клон с новыми правилами доигрывает раздачи только законными ходами', { timeout: 60_000 }, () => {
  const rng = createRng(77);
  for (let i = 0; i < 60; i++) {
    const deal = play(randomHands(rng), (i % 4) as Seat, [DEFAULT_RULES, OPPONENT_RULES, DEFAULT_RULES, OPPONENT_RULES]);
    expect(['finished', 'redeal']).toContain(deal.phase);
  }
});

/** CLONE_ARENA=число раздач: клон (с партнёром на старых или новых правилах) против соперников на старых. */
describe.runIf(env('CLONE_ARENA'))('клон против старых ботов', () => {
  const drop = (env('CLONE_OFF') ?? '').split(',').filter(Boolean).map(Number);
  const clone = without(...drop);
  const cases: [string, CloneRules][] = [['партнёр на старых', OPPONENT_RULES], ['партнёр на новых', clone]];
  it.each(cases)('%s', { timeout: 600_000 }, (name, partner) => {
    const rng = createRng(Number(env('CLONE_SEED') ?? 1));
    const n = Number(env('CLONE_ARENA'));
    const old = OPPONENT_RULES;
    let ours = 0;
    let theirs = 0;
    const diffs: number[] = [];
    const contracts = [0, 0];
    const made = [0, 0];
    const run = (hands: Card[][], dealer: Seat, side: 0 | 1) => {
      const deal = play(hands, dealer, side === 0 ? [partner, old, clone, old] : [old, partner, old, clone]);
      const r = deal.result;
      if (!r) return 0;
      const us = r.contract.team === side ? 0 : 1;
      contracts[us]++;
      if (r.made) made[us]++;
      ours += r.score[side];
      theirs += r.score[1 - side];
      return r.score[side] - r.score[1 - side];
    };
    for (let i = 0; i < n; i++) {
      const hands = randomHands(rng);
      diffs.push(run(hands, (i % 4) as Seat, 0) + run(hands, (i % 4) as Seat, 1));
    }
    const mean = diffs.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(diffs.reduce((a, b) => a + (b - mean) ** 2, 0) / n / n);
    console.log(
      `${name}: счёт ${ours}:${theirs}, разница за раздачу ${(mean / 2).toFixed(2)} ± ${(sd / 2).toFixed(2)};` +
        ` заказы ${contracts.join(':')}, выполнено ${made.map((m, i) => `${((100 * m) / contracts[i]).toFixed(0)}%`).join(':')}`,
    );
  });
});
