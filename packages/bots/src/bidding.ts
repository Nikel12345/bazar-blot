import {
  MAX_BID,
  RANKS,
  SUITS,
  STRAINS,
  bidRank,
  bidValuesAbove,
  cardPower,
  partnerOf,
  teamOf,
  type Bid,
  type BidValue,
  type Call,
  type Card,
  type PlayerView,
  type Seat,
  type Strain,
  type Suit,
} from '@blot/engine';
import { countRank, holds, ofSuit } from './cards';
import { expectedBonus, expectedCardPoints } from './evaluate';
import type { CloneRules } from './rules';

interface BidCtx {
  view: PlayerView;
  rules: CloneRules;
  me: Seat;
  partner: Seat;
  hand: Card[];
  high: Bid | null;
  /** Заявки по порядку вместе с высшей заявкой перед каждой. */
  history: { bid: Bid; before: Bid | null }[];
  /** Сколько раз я уже заявлялся или пасовал: 0 — мой первый круг торга. */
  myTurns: number;
  /** Наша команда ходит первой. */
  leadFirst: boolean;
}

type Offer = { strain: Strain; value: BidValue };

const on = (ctx: BidCtx, rule: number) => ctx.rules.has(rule);
/** Запас в очках, с которым заказ по оценке руки считается выполнимым. */
const SAFETY = 5;

/** Действие в торге. Контр и реконтр бот обдумывает в свой ход, прежде чем заявиться или спасовать. */
export function chooseCall(view: PlayerView, rules: CloneRules): Call | null {
  const ctx = makeCtx(view, rules);
  const legal = view.legalActions as Call[];
  const contra = legal.find((c) => c.type === 'contra');
  if (contra && shouldContra(ctx)) return contra;
  const recontra = legal.find((c) => c.type === 'recontra');
  if (recontra && shouldRecontra(ctx)) return recontra;
  if (view.turn !== view.seat) return null;

  const offer = decideBid(ctx);
  if (offer && bidValuesAbove(ctx.high?.value ?? null).includes(offer.value)) {
    return { type: 'bid', seat: ctx.me, value: offer.value, strain: offer.strain };
  }
  return { type: 'pass', seat: ctx.me };
}

function makeCtx(view: PlayerView, rules: CloneRules): BidCtx {
  const history: BidCtx['history'] = [];
  let high: Bid | null = null;
  let myTurns = 0;
  for (const call of view.bidding.calls) {
    if (call.seat === view.seat && (call.type === 'bid' || call.type === 'pass')) myTurns++;
    if (call.type !== 'bid') continue;
    const bid: Bid = { seat: call.seat, value: call.value, strain: call.strain };
    history.push({ bid, before: high });
    high = bid;
  }
  return {
    view,
    rules,
    me: view.seat,
    partner: partnerOf(view.seat),
    hand: view.hand,
    high: view.bidding.high,
    history,
    myTurns,
    leadFirst: teamOf(view.firstPlayer) === teamOf(view.seat),
  };
}

function decideBid(ctx: BidCtx): Offer | null {
  const { high } = ctx;
  if (ctx.view.bidding.addOffer) return addOffer(ctx);
  if (high?.value === 'capot') return null;
  if (ctx.myTurns === 0) {
    return high && high.seat === ctx.partner ? respondToPartner(ctx, high) : openOrOvercall(ctx);
  }
  return laterRound(ctx);
}

// ───────────────────────────── первый круг ─────────────────────────────

/** Первая заявка или перебивание соперника по пунктам 1–6, 10–13. */
function openOrOvercall(ctx: BidCtx): Offer | null {
  const { hand } = ctx;
  const top = ctx.high ? bidRank(ctx.high.value) : null;
  // Открыть торг на `open` или поднять ставку соперника на `raise`.
  const level = (open: number, raise: number) => (top === null ? open : top + raise);
  const offers: Offer[] = [];

  for (const suit of SUITS) {
    const jack = holds(hand, suit, 'J');
    const nine = holds(hand, suit, '9');
    const count = ofSuit(hand, suit).length;
    const terzAce = holds(hand, suit, 'Q') && holds(hand, suit, 'K') && holds(hand, suit, 'A');
    // 1. Без валета или девятки козырь не заказывать; 2. кроме терза с тузом.
    if (on(ctx, 1) && !jack && !nine && !(on(ctx, 2) && terzAce)) continue;
    let value: number | null = null;
    if (on(ctx, 12) && jack && nine && count >= 4) value = level(10, 2);
    else if (on(ctx, 11) && jack && nine && count >= 3) value = level(9, 2);
    else if (on(ctx, 10) && (jack || nine)) value = level(8, 1);
    else if (on(ctx, 13) && nine && holds(hand, suit, 'A') && count >= 3 && longSideAceTen(hand, suit)) {
      value = level(8, 1);
    } else if (on(ctx, 2) && terzAce) value = level(8, 1);
    else if (maxValue(ctx, suit) >= level(8, 1)) value = level(8, 1);
    if (value !== null) offers.push({ strain: suit, value });
  }

  const aces = countRank(hand, 'A');
  const tens = countRank(hand, '10');
  let nt: number | null = null;
  if (on(ctx, 6) && aces >= 3) nt = level(9, 2); // 6. Три туза — А9 или +2.
  else if (aces === 2 && tens === 0) {
    if (on(ctx, 5) && level(8, 1) <= 10) nt = level(8, 1); // 5. Голые два туза — А8 или +1, не выше 10.
  } else if (on(ctx, 4) && aces === 2) nt = level(8, 1); // 4. Два туза — А8 или +1.
  else if ((aces >= 2 || (aces === 1 && !on(ctx, 3))) && maxValue(ctx, 'NT') >= level(8, 1)) nt = level(8, 1);
  if (nt !== null) offers.push({ strain: 'NT', value: nt });

  // Соперник перебил партнёра: поддержать масть партнёра, если в ней у меня валет или девятка.
  const partnerBid = lastBidOf(ctx, ctx.partner);
  if (top !== null && partnerBid) {
    const s = partnerBid.strain;
    if (s === 'NT' ? aces > 0 : holds(hand, s, 'J') || holds(hand, s, '9')) offers.push({ strain: s, value: top + 1 });
  }

  // Перебивать соперника — только если рука хоть немного это оправдывает.
  return bestOffer(
    ctx,
    offers.filter((o) => typeof o.value === 'number' && o.value <= MAX_BID && (top === null || o.value <= maxValue(ctx, o.strain) + 1)),
  );
}

/** Партнёр заказал, соперники не перебили: ответ по пунктам 7, 14–16, 30, 40, 41. */
function respondToPartner(ctx: BidCtx, high: Bid): Offer | null {
  const { hand } = ctx;
  if (high.value === 'capot') return null;
  const value = high.value;
  const aces = countRank(hand, 'A');

  if (high.strain === 'NT') {
    // 30. Партнёр заказал А8, у меня нет туза — заказать козырь с валетом и ещё двумя картами масти.
    if (on(ctx, 30) && aces === 0 && value === 8) {
      const suits = SUITS.filter((s) => holds(hand, s, 'J') && ofSuit(hand, s).length >= 3);
      const best = bestOffer(ctx, suits.map((s) => ({ strain: s, value: 9 })));
      if (best) return best;
    }
    // 7. Поднять бескозырную ставку партнёра на число своих тузов; 41 — на один.
    if (aces > 0 && on(ctx, 7)) return { strain: 'NT', value: Math.min(value + aces, MAX_BID) };
    if (aces > 0 && on(ctx, 41) && ctx.view.firstPlayer === ctx.partner) return { strain: 'NT', value: value + 1 };
    return null;
  }

  const suit = high.strain;
  const jack = holds(hand, suit, 'J');
  const nine = holds(hand, suit, '9');
  const count = ofSuit(hand, suit).length;
  // 40. Партнёр заказал козырь с валетом, у меня девятка и ещё два козыря, остальное я забираю — капут.
  if (on(ctx, 40) && nine && !jack && count >= 3 && sideAllWinners(hand, suit)) return { strain: suit, value: 'capot' };
  // 15. Поднять на один за валета и за девятку и на число тузов, не считая козырного.
  if (on(ctx, 15) && (jack || nine)) {
    const raise = Number(jack) + Number(nine) + SUITS.filter((s) => s !== suit && holds(hand, s, 'A')).length;
    return { strain: suit, value: Math.min(value + raise, MAX_BID) };
  }
  // 16. Голый валет или девятка в масти партнёра — поднять на один.
  if (on(ctx, 16) && count === 1 && (jack || nine)) return { strain: suit, value: value + 1 };
  // 14. Без валета и девятки в масти партнёра на первом круге не поднимать.
  if (on(ctx, 14)) return null;
  return evaluationBid(ctx);
}

// ───────────────────────────── дальше ─────────────────────────────

/** Второй и следующие круги: 27 — поднимать с учётом карт; 41, 42 — счёт взяток в бескозырной игре. */
function laterRound(ctx: BidCtx): Offer | null {
  const high = ctx.high;
  if (!high) return openOrOvercall(ctx);
  if (teamOf(high.seat) === teamOf(ctx.me)) return high.strain === 'NT' ? noTrumpTricks(ctx, high) : null;
  return on(ctx, 27) ? evaluationBid(ctx) : null;
}

/** Предложение «добавить заказ»: только если рука тянет на капут. */
function addOffer(ctx: BidCtx): Offer | null {
  const high = ctx.high;
  if (!high) return null;
  if (capotLikely(ctx, high.strain)) return { strain: high.strain, value: 'capot' };
  return high.strain === 'NT' ? noTrumpTricks(ctx, high) : null;
}

/** Перебить соперника по оценке руки: наименьшая заявка, которую рука выполнит с запасом. */
function evaluationBid(ctx: BidCtx): Offer | null {
  const value = ctx.high ? bidRank(ctx.high.value) + 1 : 8;
  if (value > MAX_BID) return null;
  const strains = STRAINS.filter((s) => maxValue(ctx, s) >= value && !blockedSwitch(ctx, s));
  return bestOffer(ctx, strains.map((strain) => ({ strain, value })));
}

/** 29. Партнёр открыл торг с 10 — не менять козырь без «50» с валетом и девяткой. */
function blockedSwitch(ctx: BidCtx, strain: Strain): boolean {
  if (!on(ctx, 29)) return false;
  const first = ctx.history.find((h) => h.bid.seat === ctx.partner);
  if (!first || first.before !== null || first.bid.value !== 10 || first.bid.strain === strain) return false;
  if (strain === 'NT') return true;
  const run = topSequence(ofSuit(ctx.hand, strain).map((c) => RANKS.indexOf(c.rank)));
  return !(run.length >= 4 && run.includes(RANKS.indexOf('J')) && run.includes(RANKS.indexOf('9')));
}

/**
 * 41, 42. Бескозырная игра нашей команды: поочерёдно поднимаем на один за каждую лишнюю верную взятку;
 * когда вместе набираем все 8 взяток — капут.
 */
function noTrumpTricks(ctx: BidCtx, high: Bid): Offer | null {
  if (high.value === 'capot') return null;
  const partnerLeads = ctx.view.firstPlayer === ctx.partner;
  const theyLead = teamOf(ctx.view.firstPlayer) !== teamOf(ctx.me);
  const fourAces = countRank(ctx.hand, 'A') + partnerShownAces(ctx) >= 4;
  if (!((on(ctx, 41) && partnerLeads) || (on(ctx, 42) && theyLead && fourAces))) return null;
  const tricks = noTrumpSureTricks(ctx.hand) + partnerShownAces(ctx);
  if (tricks >= 8) return { strain: 'NT', value: 'capot' };
  // Заявка А8 обещает две взятки, каждая следующая единица — ещё одну.
  return tricks > high.value - 6 && high.seat === ctx.partner ? { strain: 'NT', value: high.value + 1 } : null;
}

// ───────────────────────────── контр и реконтр ─────────────────────────────

function shouldContra(ctx: BidCtx): boolean {
  const high = ctx.high;
  if (!high || on(ctx, 17)) return false;
  // 18. Не ставить контр, пока партнёр торгуется.
  if (on(ctx, 18) && partnerStillBidding(ctx)) return false;
  if (high.value === 'capot') return capotStopper(ctx.hand, high.strain);
  // Сколько наберут заказавшие, если у меня такие карты: они сильнее среднего, раз заказали.
  const ours = expectedCardPoints(ctx.hand, high.strain, ctx.leadFirst) - 10;
  const theirs = 162 - ours + 15;
  return theirs < high.value * 10 - 10;
}

function shouldRecontra(ctx: BidCtx): boolean {
  const high = ctx.high;
  if (!high) return false;
  if (high.value === 'capot') return capotLikely(ctx, high.strain);
  return teamEstimate(ctx, high.strain) >= high.value * 10 + 20;
}

function partnerStillBidding(ctx: BidCtx): boolean {
  const calls = ctx.view.bidding.calls.filter((c) => c.seat === ctx.partner && (c.type === 'bid' || c.type === 'pass'));
  return calls.length > 0 && calls[calls.length - 1].type === 'bid';
}

/** Против капута хватит одной верной взятки. */
function capotStopper(hand: Card[], strain: Strain): boolean {
  if (strain === 'NT') return countRank(hand, 'A') > 0 || SUITS.some((s) => holds(hand, s, 'K') && ofSuit(hand, s).length >= 3);
  const trumps = ofSuit(hand, strain);
  return (
    holds(hand, strain, 'J') ||
    (holds(hand, strain, '9') && trumps.length >= 2) ||
    (holds(hand, strain, 'A') && trumps.length >= 3)
  );
}

// ───────────────────────────── оценка ─────────────────────────────

/** Сколько очков (карты + комбинации + блот) наберёт наша команда, если заказ будет в `strain`. */
function teamEstimate(ctx: BidCtx, strain: Strain): number {
  return (
    expectedCardPoints(ctx.hand, strain, ctx.leadFirst) +
    expectedBonus(ctx.hand, strain) +
    partnerBoost(ctx, strain) -
    opponentPenalty(ctx, strain)
  );
}

/** Самая высокая заявка, которую рука выполнит с запасом. */
function maxValue(ctx: BidCtx, strain: Strain): number {
  return Math.min(MAX_BID, Math.floor((teamEstimate(ctx, strain) - SAFETY) / 10));
}

function bestOffer(ctx: BidCtx, offers: Offer[]): Offer | null {
  let best: Offer | null = null;
  let bestMargin = -Infinity;
  for (const offer of offers) {
    const margin = teamEstimate(ctx, offer.strain) - bidRank(offer.value) * 10;
    if (margin > bestMargin) {
      best = offer;
      bestMargin = margin;
    }
  }
  return best;
}

/** Что известно о руке партнёра из его заявок (по тем же пунктам, по которым заявляется бот). */
function partnerBoost(ctx: BidCtx, strain: Strain): number {
  const mine = ctx.history.filter((h) => h.bid.seat === ctx.partner);
  if (mine.length === 0) return 0;
  if (strain === 'NT') {
    const avg = (4 - countRank(ctx.hand, 'A')) / 3;
    return Math.max(0, partnerShownAces(ctx) - avg) * 18;
  }
  let boost = 0;
  for (const { bid, before } of mine) {
    if (bid.strain === 'NT') boost = Math.max(boost, 6);
    if (bid.strain !== strain) continue;
    // Валет или девятка (п. 10), прыжок на две — валет и девятка (пп. 11, 12), поддержка — валет/девятка и тузы (п. 15).
    const jump = before === null ? bidRank(bid.value) - 8 : bidRank(bid.value) - bidRank(before.value);
    boost = Math.max(boost, jump >= 2 ? 20 : 12);
  }
  return boost;
}

function opponentPenalty(ctx: BidCtx, strain: Strain): number {
  const theirs = ctx.history.filter((h) => teamOf(h.bid.seat) !== teamOf(ctx.me)).map((h) => h.bid.strain);
  if (theirs.includes(strain)) return strain === 'NT' ? 12 : 10;
  return theirs.includes('NT') ? 4 : 0;
}

/** Сколько тузов партнёр показал бескозырными заявками (пп. 4–7). */
function partnerShownAces(ctx: BidCtx): number {
  let aces = 0;
  for (const { bid, before } of ctx.history) {
    if (bid.seat !== ctx.partner || bid.strain !== 'NT') continue;
    if (before === null) aces = Math.max(aces, 2 + bidRank(bid.value) - 8);
    else if (before.seat === ctx.me && before.strain === 'NT') aces = Math.max(aces, bidRank(bid.value) - bidRank(before.value));
    else aces = Math.max(aces, 1 + bidRank(bid.value) - bidRank(before.value));
  }
  return Math.min(aces, 4 - countRank(ctx.hand, 'A'));
}

/** Верные взятки без козыря: туз и идущие за ним подряд старшие карты масти. */
function noTrumpSureTricks(hand: Card[]): number {
  return SUITS.reduce((sum, s) => sum + topRun(hand, s, 'NT'), 0);
}

/** Сколько старших карт масти подряд, начиная с самой старшей. */
function topRun(hand: Card[], suit: Suit, strain: Strain): number {
  const powers = ofSuit(hand, suit).map((c) => cardPower(c, strain)).sort((a, b) => b - a);
  let run = 0;
  while (run < powers.length && powers[run] === 7 - run) run++;
  return run;
}

/** Все некозырные карты — старшие подряд (туз, туз-десятка, …): эти взятки мои. */
function sideAllWinners(hand: Card[], trump: Suit): boolean {
  return SUITS.every((s) => s === trump || topRun(hand, s, trump) === ofSuit(hand, s).length);
}

/** Капут почти наверняка: старшие козыри и все остальные карты — верные взятки. */
function capotLikely(ctx: BidCtx, strain: Strain): boolean {
  const { hand } = ctx;
  if (strain === 'NT') return noTrumpSureTricks(hand) + partnerShownAces(ctx) >= 8;
  const trumps = ofSuit(hand, strain).length;
  return topRun(hand, strain, strain) >= 3 && trumps >= 5 && sideAllWinners(hand, strain);
}

function longSideAceTen(hand: Card[], trump: Suit): boolean {
  return SUITS.some((s) => s !== trump && holds(hand, s, 'A') && holds(hand, s, '10') && ofSuit(hand, s).length >= 3);
}

/** Самая длинная последовательность подряд в естественном порядке (индексы RANKS). */
function topSequence(indices: number[]): number[] {
  const set = new Set(indices);
  let best: number[] = [];
  for (const start of indices) {
    if (set.has(start - 1)) continue;
    const run: number[] = [];
    for (let i = start; set.has(i); i++) run.push(i);
    if (run.length > best.length) best = run;
  }
  return best;
}

function lastBidOf(ctx: BidCtx, seat: Seat): Bid | null {
  for (let i = ctx.history.length - 1; i >= 0; i--) if (ctx.history[i].bid.seat === seat) return ctx.history[i].bid;
  return null;
}
