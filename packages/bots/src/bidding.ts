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
import {
  fourOfAKind,
  highNoTrumpOvercall,
  highOvercall,
  isLongSuit,
  openingLevel,
  possibleTrumpBonus,
  secondRoundRaise,
  trumpCeiling,
} from './handCombos';
import { isActive, type CloneRules } from './rules';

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

const on = (ctx: BidCtx, rule: number) => isActive(ctx.rules, rule);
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

  const offer = withinCeiling(ctx, decideBid(ctx));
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
  // 46–48. Соперник перебил партнёра — всё равно ответить на заявку партнёра, считая от последней ставки.
  const partners = lastBidOf(ctx, ctx.partner);
  const support = partners && supportPartner(ctx, partners);
  if (support) return support;
  const kare = kareOffer(ctx);
  if (kare) return kare;
  // 45. Соперник заказал 8–11: на сколько перебивать, решает комбинация, а не оценка руки.
  const byCombo = on(ctx, 45) && top !== null && top <= 11;
  const highBid = byCombo && top >= 10;
  // Открыть торг на `open` или поднять ставку соперника на `raise`.
  const level = (open: number, raise: number) => (top === null ? open : top + raise);
  const offers: Offer[] = [];
  // Заявки по комбинациям новой инструкции: они важнее старых пунктов, из нескольких берём самую высокую.
  const combos: Offer[] = [];

  for (const suit of SUITS) {
    // 46, 47. Поднимать масть партнёра не за что (см. supportPartner) — своей комбинацией её тоже не поднимаем.
    if (partners?.strain === suit && on(ctx, isStrongBid(ctx, partners) ? 47 : 46)) continue;
    const jack = holds(hand, suit, 'J');
    const nine = holds(hand, suit, '9');
    const count = ofSuit(hand, suit).length;
    const terzAce = holds(hand, suit, 'Q') && holds(hand, suit, 'K') && holds(hand, suit, 'A');
    // 1. Без валета или девятки козырь не заказывать; 2. кроме терза с тузом.
    if (on(ctx, 1) && !jack && !nine && !(on(ctx, 2) && terzAce)) continue;
    let value: number | null = null;
    const combo = openingLevel(hand, suit);
    if (highBid) {
      const raise = highOvercall(hand, suit);
      if (raise > 0) value = top + raise;
    } else if (on(ctx, 44) && jack && nine && combo !== null) value = level(combo, 2);
    else if (on(ctx, 12) && jack && nine && count >= 4) value = level(10, 2);
    else if (on(ctx, 11) && jack && nine && count >= 3) value = level(9, 2);
    else if (on(ctx, 43) && (jack || nine)) value = combo === null ? null : level(8, 1);
    else if (on(ctx, 10) && (jack || nine)) value = level(8, 1);
    else if (on(ctx, 13) && nine && holds(hand, suit, 'A') && count >= 3 && longSideAceTen(hand, suit)) {
      value = level(8, 1);
    } else if (on(ctx, 2) && terzAce) value = level(8, 1);
    else if (maxValue(ctx, suit) >= level(8, 1)) value = level(8, 1);
    if (value === null) continue;
    offers.push({ strain: suit, value });
    if (highBid || (combo !== null && on(ctx, combo === 8 ? 43 : 44))) combos.push({ strain: suit, value });
  }

  const aces = countRank(hand, 'A');
  const tens = countRank(hand, '10');
  let nt: number | null = null;
  if (highBid) {
    const raise = highNoTrumpOvercall(hand);
    if (raise > 0) nt = top + raise;
  } else if (on(ctx, 6) && aces >= 3) nt = level(9, 2); // 6. Три туза — А9 или +2.
  else if (aces === 2 && tens === 0) {
    if (on(ctx, 5) && level(8, 1) <= 10) nt = level(8, 1); // 5. Голые два туза — А8 или +1, не выше 10.
  } else if (on(ctx, 4) && aces === 2) nt = level(8, 1); // 4. Два туза — А8 или +1.
  else if ((aces >= 2 || (aces === 1 && !on(ctx, 3))) && maxValue(ctx, 'NT') >= level(8, 1)) nt = level(8, 1);
  // 53. Ход мой и на руках туз, десятка и ещё четыре карты масти — А8.
  const sixCards = SUITS.some((s) => isLongSuit(hand, s) && ofSuit(hand, s).length >= 6);
  if (nt === null && on(ctx, 53) && top === null && ctx.view.firstPlayer === ctx.me && sixCards) nt = 8;
  if (nt !== null) {
    offers.push({ strain: 'NT', value: nt });
    if (highBid || on(ctx, aces >= 3 ? 44 : aces === 2 ? 43 : 53)) combos.push({ strain: 'NT', value: nt });
  }
  if (combos.length > 0 && (top === null || byCombo)) {
    const highest = Math.max(...combos.map((o) => bidRank(o.value)));
    return bestOffer(ctx, combos.filter((o) => bidRank(o.value) === highest && highest <= MAX_BID));
  }

  // Соперник перебил партнёра: поддержать масть партнёра, если в ней у меня валет или девятка.
  if (top !== null && partners && !on(ctx, 46)) {
    const s = partners.strain;
    if (s === 'NT' ? aces > 0 : holds(hand, s, 'J') || holds(hand, s, '9')) offers.push({ strain: s, value: top + 1 });
  }

  // Перебивать соперника — только если рука хоть немного это оправдывает.
  return bestOffer(
    ctx,
    offers.filter((o) => typeof o.value === 'number' && o.value <= MAX_BID && (top === null || byCombo || o.value <= maxValue(ctx, o.strain) + 1)),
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
    const support = supportPartner(ctx, high);
    if (support) return support;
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
  const kare = kareOffer(ctx);
  if (kare) return kare;
  const support = supportPartner(ctx, high);
  if (support) return support;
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

/** Партнёр открыл с 9 и выше или поднял ставку на две и больше. */
function isStrongBid(ctx: BidCtx, partners: Bid): boolean {
  const before = ctx.history.find((h) => h.bid.seat === ctx.partner && bidRank(h.bid.value) === bidRank(partners.value))!.before;
  return bidRank(partners.value) - (before ? bidRank(before.value) : 7) >= 2;
}

/**
 * 46–48. Ответ на заявку партнёра. Ставку поднимаем от последней заявки, даже если её сделал соперник:
 * партнёр 8, соперник 10, у меня девятка и два туза — 13.
 */
function supportPartner(ctx: BidCtx, partners: Bid): Offer | null {
  const { hand, high } = ctx;
  if (!high || high.value === 'capot') return null;
  const { strain } = partners;
  const strong = isStrongBid(ctx, partners);
  let raise = 0;
  if (strain === 'NT') {
    // 48. На число тузов, а сильную заявку — на число своих верных взяток.
    const aces = countRank(hand, 'A');
    if (on(ctx, 48) && aces > 0) raise = strong ? noTrumpSureTricks(hand) : aces;
  } else {
    const sideAces = SUITS.filter((s) => s !== strain && holds(hand, s, 'A')).length;
    const honour = holds(hand, strain, 'J') || holds(hand, strain, '9');
    // 47. Сильную заявку — на число тузов. 46. Обычную — на одну за валета или девятку и на число тузов,
    // а если валет или девятка голые — только на одну.
    if (strong) raise = on(ctx, 47) ? sideAces : 0;
    else if (on(ctx, 46) && honour) raise = ofSuit(hand, strain).length === 1 ? 1 : 1 + sideAces;
  }
  return raise > 0 ? { strain, value: Math.min(high.value + raise, MAX_BID) } : null;
}

/** 51. Заявка с каре на руках. */
function kareOffer(ctx: BidCtx): Offer | null {
  if (!on(ctx, 51)) return null;
  const { hand, high } = ctx;
  if (high && teamOf(high.seat) === teamOf(ctx.me)) return null;
  const rank = fourOfAKind(hand);
  const value = high ? bidRank(high.value) + 1 : 8;
  const bySize = [...SUITS].sort((a, b) => ofSuit(hand, b).length - ofSuit(hand, a).length);
  const affordable = (strain: Strain | undefined): Offer | null =>
    strain && (!high || value <= maxValue(ctx, strain) + 1) ? { strain, value } : null;
  // Девятки, короли и дамы: если козырь тянет на 9 или 10, заказ по комбинации (пп. 44, 45).
  const byLevel = (suit: Suit | undefined): Offer | null => {
    const combo = suit ? comboValue(ctx, suit) : null;
    return suit && combo !== null ? { strain: suit, value: combo } : affordable(suit);
  };
  switch (rank) {
    case 'J': {
      // Каждый круг — новая масть, пока партнёр не выберет подходящую.
      const chosen = lastBidOf(ctx, ctx.partner)?.strain;
      if (chosen && chosen !== 'NT') return affordable(chosen);
      const named = new Set(ctx.history.filter((h) => h.bid.seat === ctx.me).map((h) => h.bid.strain));
      return affordable(bySize.find((s) => !named.has(s)) ?? bySize[0]);
    }
    case '9':
      return byLevel(bySize.find((s) => ofSuit(hand, s).length >= 3));
    case 'K':
    case 'Q':
      return byLevel(
        bySize.find((s) => ofSuit(hand, s).length >= 3 && (holds(hand, s, 'J') || holds(hand, s, '9'))),
      );
    case '10':
      return countRank(hand, 'A') > 0 ? affordable('NT') : null;
    default:
      return null;
  }
}

/** 43–45. Заявка, которую комбинация в этой масти даёт против нынешней ставки; null — комбинации нет. */
function comboValue(ctx: BidCtx, suit: Suit): number | null {
  const top = ctx.high ? bidRank(ctx.high.value) : null;
  if (top !== null && top >= 10) {
    const raise = on(ctx, 45) && top <= 11 ? highOvercall(ctx.hand, suit) : 0;
    return raise > 0 ? top + raise : null;
  }
  const level = openingLevel(ctx.hand, suit);
  if (level === null || !on(ctx, level === 8 ? 43 : 44)) return null;
  if (top === null) return level;
  return on(ctx, 45) ? top + (level === 8 ? 1 : 2) : null;
}

/** 50. Не торговаться выше предела, который дают комбинации, блот и тузы. */
function withinCeiling(ctx: BidCtx, offer: Offer | null): Offer | null {
  if (!offer || offer.value === 'capot' || !on(ctx, 50)) return offer;
  const ceiling = bidCeiling(ctx, offer.strain);
  if (ceiling === null || offer.value <= ceiling) return offer;
  return ctx.high && bidRank(ctx.high.value) >= ceiling ? null : { strain: offer.strain, value: ceiling };
}

function bidCeiling(ctx: BidCtx, strain: Strain): number | null {
  const mine = countRank(ctx.hand, 'A');
  const partners = shownNoTrumpTricks(ctx, ctx.partner);
  if (strain === 'NT') return mine + partners >= 4 ? 13 : null;
  // Партнёр поднял мой козырь на две и больше — у него есть туз.
  const raisedByAce = ctx.history.some(
    ({ bid, before }) =>
      bid.seat === ctx.partner &&
      bid.strain === strain &&
      before !== null &&
      bidRank(bid.value) - bidRank(before.value) >= 2 &&
      ctx.history.some((h) => h.bid.seat === ctx.me && h.bid.strain === strain),
  );
  return trumpCeiling(ctx.hand, strain, mine > 0 || partners > 0 || raisedByAce);
}

// ───────────────────────────── дальше ─────────────────────────────

/** Второй и следующие круги: 27 — поднимать с учётом карт; 41, 42 — счёт взяток в бескозырной игре. */
function laterRound(ctx: BidCtx): Offer | null {
  const high = ctx.high;
  if (!high) return openOrOvercall(ctx);
  const kare = fourOfAKind(ctx.hand) === 'J' ? kareOffer(ctx) : null;
  if (kare) return kare;
  // Партнёр назвал масть, в которой я ещё не заявлялся, — сначала ответить на неё.
  const partners = lastBidOf(ctx, ctx.partner);
  if (partners && !ctx.history.some((h) => h.bid.seat === ctx.me && h.bid.strain === partners.strain)) {
    const support = supportPartner(ctx, partners);
    if (support) return support;
  }
  const bonus = secondRoundOffer(ctx, high);
  if (bonus) return bonus;
  if (teamOf(high.seat) === teamOf(ctx.me)) return high.strain === 'NT' ? noTrumpTricks(ctx, high) : null;
  return on(ctx, 27) ? evaluationBid(ctx) : null;
}

/** 52. Второй круг: прибавка за терз с тузом, «50» и каре, а после двух пасов — козырь из пяти карт с терзом. */
function secondRoundOffer(ctx: BidCtx, high: Bid): Offer | null {
  if (!on(ctx, 52) || ctx.myTurns !== 1 || high.value === 'capot') return null;
  const ours = lastBidOf(ctx, ctx.partner) ?? lastBidOf(ctx, ctx.me);
  if (ours) {
    const raise = secondRoundRaise(ctx.hand);
    const value = Math.min(high.value + raise, maxValue(ctx, ours.strain));
    return raise > 0 && value > high.value ? { strain: ours.strain, value } : null;
  }
  const suit = SUITS.find(
    (s) => ofSuit(ctx.hand, s).length >= 5 && (['Q', 'K', 'A'] as const).every((r) => holds(ctx.hand, s, r)),
  );
  const value = high.value + 1;
  return suit && value <= maxValue(ctx, suit) + 1 ? { strain: suit, value } : null;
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
  if (on(ctx, 49) && countRank(ctx.hand, 'A') + shownNoTrumpTricks(ctx, ctx.partner) >= 4) return fourAcesOffer(ctx, high);
  const partnerLeads = ctx.view.firstPlayer === ctx.partner;
  const theyLead = teamOf(ctx.view.firstPlayer) !== teamOf(ctx.me);
  const fourAces = countRank(ctx.hand, 'A') + partnerShownAces(ctx) >= 4;
  if (!((on(ctx, 41) && partnerLeads) || (on(ctx, 42) && theyLead && fourAces))) return null;
  const tricks = noTrumpSureTricks(ctx.hand) + partnerShownAces(ctx);
  if (tricks >= 8) return { strain: 'NT', value: 'capot' };
  // Заявка А8 обещает две взятки, каждая следующая единица — ещё одну.
  return tricks > high.value - 6 && high.seat === ctx.partner ? { strain: 'NT', value: high.value + 1 } : null;
}

/** 49. У нас с партнёром четыре туза: поднять на взятки, о которых я ещё не сказал; все восемь — капут. */
function fourAcesOffer(ctx: BidCtx, high: Bid): Offer | null {
  if (high.value === 'capot') return null;
  const mine = noTrumpSureTricks(ctx.hand);
  if (mine + shownNoTrumpTricks(ctx, ctx.partner) >= 8) return { strain: 'NT', value: 'capot' };
  const untold = mine - shownNoTrumpTricks(ctx, ctx.me);
  return untold > 0 ? { strain: 'NT', value: high.value + untold } : null;
}

/** Сколько взяток без козыря игрок показал заявками: А8 — два туза, каждая прибавка — ещё одна взятка. */
function shownNoTrumpTricks(ctx: BidCtx, seat: Seat): number {
  let shown = 0;
  ctx.history.forEach(({ bid, before }, i) => {
    if (bid.seat !== seat || bid.strain !== 'NT') return;
    const raise = before === null ? 0 : bidRank(bid.value) - bidRank(before.value);
    const teamBid = ctx.history.slice(0, i).some((h) => h.bid.strain === 'NT' && teamOf(h.bid.seat) === teamOf(seat));
    if (before === null) shown = bidRank(bid.value) - 6;
    else if (!teamBid) shown = 1 + raise;
    else shown += raise;
  });
  return shown;
}

// ───────────────────────────── контр и реконтр ─────────────────────────────

function shouldContra(ctx: BidCtx): boolean {
  const high = ctx.high;
  if (!high || on(ctx, 17)) return false;
  // 54. Контр — только после паса партнёра и не на 8, 9, 10.
  if (on(ctx, 54) && (!partnerPassed(ctx) || (high.value !== 'capot' && high.value <= 10))) return false;
  // 18. Не ставить контр, пока партнёр торгуется.
  if (on(ctx, 18) && partnerStillBidding(ctx)) return false;
  if (high.value === 'capot') return capotStopper(ctx.hand, high.strain);
  // Сколько наберут заказавшие, если у меня такие карты: они сильнее среднего, раз заказали.
  const ours = expectedCardPoints(ctx.hand, high.strain, ctx.leadFirst) - 10;
  const bonus = on(ctx, 54) && high.strain !== 'NT' ? possibleTrumpBonus(ctx.hand, high.strain) : 0;
  const theirs = 162 - ours + 15 + bonus;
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

function partnerPassed(ctx: BidCtx): boolean {
  const calls = ctx.view.bidding.calls.filter((c) => c.seat === ctx.partner && (c.type === 'bid' || c.type === 'pass'));
  return calls.at(-1)?.type === 'pass';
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
