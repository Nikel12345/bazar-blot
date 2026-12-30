import {
  SEATS,
  SUITS,
  cardPoints,
  cardPower,
  isTrump,
  legalCards,
  sameCard,
  teamOf,
  trickWinner,
  type Card,
  type PlayedCard,
  type PlayerView,
  type Seat,
  type Suit,
} from '@blot/engine';
import { cheapest, holds, ofSuit, reverseSuit, richest, strongest } from './cards';
import { ENDGAME_CARDS, endgameCard } from './endgame';
import {
  buildKnowledge,
  canHold,
  chanceHasAny,
  higherUnseen,
  isMaster,
  isOpponent,
  opponentTrumps,
  seatsAfterMe,
  surelyHolds,
  trickPoints,
  type Knowledge,
} from './knowledge';
import { hasLongSuit, isLongSuit } from './handCombos';
import { isActive, type CloneRules } from './rules';
import {
  bidStrain,
  initialHand,
  lastBidSuit,
  myTrumps,
  partnerAceSequenceSuits,
  partnerAceSignals,
  partnerFirstTrumpDiscard,
  partnerRaisedMe,
  partnerRefusedSuits,
  partnerTenSequenceSuits,
  playedBy,
  saidContra,
  teamOrder,
  type TeamOrder,
} from './signals';

interface Ctx {
  k: Knowledge;
  rules: CloneRules;
  legal: Card[];
  /** Кто в нашей команде назвал козырь или бескозырную; null — заказ у соперников. */
  order: TeamOrder | null;
}

const on = (ctx: Ctx, rule: number) => isActive(ctx.rules, rule);

/** Ход в розыгрыше: заход или ответ на взятку. */
export function chooseCard(view: PlayerView, rules: CloneRules): Card | null {
  const legal = legalCardsOf(view);
  if (legal.length <= 1) return legal[0] ?? null;
  const k = buildKnowledge(view);
  const ctx: Ctx = { k, rules, legal, order: teamOrder(k) };
  const card = k.trick.length === 0 ? leadCard(ctx) : followCard(ctx);
  return legal.find((c) => sameCard(c, card)) ?? legal[0];
}

// Сначала пункты настройки клона, затем точный расчёт конца раздачи, затем общие правила игры.

function leadCard(ctx: Ctx): Card {
  const { k, legal } = ctx;
  const card = leadConvention(ctx) ?? exactCard(k, legal) ?? chooseLead(ctx);
  const banned = bannedLeads(ctx);
  if (!banned.some((c) => sameCard(c, card))) return card;
  // Запрет важнее расчёта: выбираем заново из остальных карт.
  const allowed = legal.filter((c) => !banned.includes(c));
  const rest: Ctx = { ...ctx, k: { ...k, hand: allowed }, legal: allowed };
  return leadConvention(rest) ?? exactCard(k, allowed) ?? chooseLead(rest);
}

function followCard(ctx: Ctx): Card {
  const legal = withoutTenDiscards(ctx);
  return followConvention(ctx) ?? exactCard(ctx.k, legal) ?? chooseFollow({ ...ctx, legal });
}

function exactCard(k: Knowledge, legal: Card[]): Card | null {
  return k.hand.length <= ENDGAME_CARDS && !k.capot ? endgameCard(k, legal) : null;
}

/**
 * Карты, с которых ходить нельзя, пока есть другие: 60 — масть, которую партнёр сбросил на мой козырь или мою масть;
 * 59 — голый туз, если я заказал от 9 без поддержки. В капуте запретов нет: там нужна каждая взятка.
 */
function bannedLeads(ctx: Ctx): Card[] {
  const { k, legal, order } = ctx;
  if (!k.declarers || k.capot) return [];
  const start = initialHand(k);
  const invited = partnerAceSignals(k);
  const side = legal.filter((c) => !isTrump(c, k.strain) && !invited.includes(c.suit));

  // Длинную масть без козыря забираем целиком (57), даже если партнёр её сбросил.
  const refused = on(ctx, 60)
    ? partnerRefusedSuits(k).filter((s) => k.trump || !(on(ctx, 57) && isLongSuit(start, s)))
    : [];
  let banned = side.filter((c) => refused.includes(c.suit));

  if (on(ctx, 59) && k.trump && order?.owner === k.me && order.level > 8 && order.support === 0) {
    // Туз в масти, которую показал или заказывал партнёр, наоборот, нужно забрать.
    const wanted = [...partnerTenSequenceSuits(k), ...partnerSuits(k)];
    const bareAces = side.filter(
      (c) => c.rank === 'A' && ofSuit(k.hand, c.suit).length === 1 && !wanted.includes(c.suit) && !banned.includes(c),
    );
    // Остались только сброшенная масть и голые тузы — остаётся запрет на сброшенную масть.
    if (banned.length + bareAces.length < legal.length) banned = [...banned, ...bareAces];
  }
  return banned.length < legal.length ? banned : [];
}

/** 63. Козырь заказал партнёр — десятки других мастей не сносить, пока есть что сбросить кроме них и тузов. */
function withoutTenDiscards(ctx: Ctx): Card[] {
  const { k, legal } = ctx;
  if (!on(ctx, 63) || !k.trump || !k.declarers || k.capot || !partnerOrdered(ctx)) return legal;
  const led = k.trick[0].card.suit;
  const discards = legal.filter((c) => c.suit !== led && !isTrump(c, k.strain));
  if (!discards.some((c) => c.rank !== '10' && c.rank !== 'A')) return legal;
  return legal.filter((c) => !(discards.includes(c) && c.rank === '10'));
}

/** Разрешённые карты; пока игрок решает про объявление, считаем их сами — карта всё равно понадобится. */
function legalCardsOf(view: PlayerView): Card[] {
  const plays = view.legalActions.flatMap((a) => (a.type === 'play' ? [a.card] : []));
  if (plays.length > 0 || !view.contract || view.turn !== view.seat) return plays;
  const trick = view.tricks[view.tricks.length - 1];
  return trick ? legalCards(view.hand, trick.cards, view.contract.strain, view.seat) : [];
}

// ───────────────────────────── ответ на взятку ─────────────────────────────

function chooseFollow(ctx: Ctx): Card {
  const { k, legal } = ctx;
  const after = seatsAfterMe(k);
  const avg = averageUnseenPoints(k);
  let best = legal[0];
  let bestValue = -Infinity;
  for (const card of legal) {
    const value = followValue(ctx, card, after, avg);
    // При равенстве оставляем более дешёвую карту.
    if (value > bestValue + 1e-6 || (Math.abs(value - bestValue) <= 1e-6 && cheapest([card, best], k.strain) === card)) {
      best = card;
      bestValue = value;
    }
  }
  return best;
}

/**
 * Ожидаемый итог хода картой `card`: (шанс взять − шанс отдать) × цена взятки − ценность карты на будущее.
 * На верную взятку партнёра так сбрасываются дорогие ненужные карты, на чужую — дешёвые.
 */
function followValue(ctx: Ctx, card: Card, after: Seat[], avg: number): number {
  const { k } = ctx;
  const trick: PlayedCard[] = [...k.trick, { seat: k.me, card }];
  const led = trick[0].card.suit;
  const winner = trickWinner(trick, k.strain);
  const best = trick.find((p) => p.seat === winner)!.card;
  let win: number;
  if (teamOf(winner) === k.team) {
    win = 1;
    for (const seat of after) if (isOpponent(k, seat)) win *= 1 - chanceBeats(k, seat, best, led);
    if (after.length === 2 && after[1] === k.partner) win += (1 - win) * 0.35;
  } else {
    win = after.includes(k.partner) ? chanceBeats(k, k.partner, best, led) * 0.8 : 0;
  }
  const stake = trickPoints(trick, k.strain) + after.length * avg + (k.trickIndex === 7 ? 10 : 0) + capotStake(k);
  return (2 * win - 1) * stake - keepValue(ctx, card);
}

/** Вероятность, что `seat` перебьёт карту `best` во взятке, где зашли в масть `led`. */
function chanceBeats(k: Knowledge, seat: Seat, best: Card, led: Suit): number {
  const higher = higherUnseen(k, best);
  if (best.suit !== led) {
    // best — козырь на чужой масти: перебить можно только старшим козырем, когда нет масти хода.
    return noneOf(k, seat, led) * chanceHasAny(k, seat, higher);
  }
  const pHigher = chanceHasAny(k, seat, higher);
  if (!k.trump || best.suit === k.trump) return pHigher;
  const trumps = k.unseen.filter((c) => c.suit === k.trump);
  return Math.min(1, pHigher + noneOf(k, seat, led) * chanceHasAny(k, seat, trumps));
}

function noneOf(k: Knowledge, seat: Seat, suit: Suit): number {
  return 1 - chanceHasAny(k, seat, k.unseen.filter((c) => c.suit === suit));
}

/** Сколько в среднем добавят во взятку те, кто ходит после меня. */
function averageUnseenPoints(k: Knowledge): number {
  if (k.unseen.length === 0) return 0;
  return (0.6 * k.unseen.reduce((sum, c) => sum + cardPoints(c, k.strain), 0)) / k.unseen.length;
}

/** В капуте каждая взятка решает исход: заказавшим нельзя отдать ни одной, защитникам нужна одна. */
function capotStake(k: Knowledge): number {
  if (!k.capot) return 0;
  const defenders = k.declarers ? 1 - k.team : k.team;
  return k.tricksWon[defenders] === 0 ? 150 : 0;
}

/**
 * Сколько очков принесёт карта, если её сохранить: старшая карта возьмёт свою взятку
 * (некозырную могут перебить козырем), младшая прикрывает десятку или короля.
 */
function keepValue(ctx: Ctx, card: Card): number {
  const { k } = ctx;
  if (k.hand.length <= 1) return 0;
  const points = cardPoints(card, k.strain);
  let value: number;
  if (isTrump(card, k.strain)) {
    if (opponentTrumps(k).length === 0) value = points + 8;
    else value = isMaster(k, card) ? points + 12 : points * 0.5 + 6;
  } else if (isMaster(k, card)) {
    value = sideSafety(k, card.suit) * (points + 8);
  } else {
    value = higherUnseen(k, card).length === 1 && points >= 4 ? 0.3 * (points + 6) : 0;
    const suit = ofSuit(k.hand, card.suit);
    if (suit.length === 2) {
      const other = suit.find((c) => !sameCard(c, card))!;
      const guarded = cardPoints(other, k.strain) >= 4 && !isMaster(k, other);
      if (guarded && cardPower(other, k.strain) > cardPower(card, k.strain)) value += 4;
    }
  }
  return value + conventionKeep(ctx, card);
}

/** Вероятность, что старшую некозырную карту этой масти никто из соперников не перебьёт козырем. */
function sideSafety(k: Knowledge, suit: Suit): number {
  if (!k.trump || suit === k.trump) return 0.95;
  const trumps = k.unseen.filter((c) => c.suit === k.trump);
  let safe = 0.95;
  for (const seat of SEATS) {
    if (isOpponent(k, seat)) safe *= 1 - noneOf(k, seat, suit) * chanceHasAny(k, seat, trumps);
  }
  return safe;
}

/** Поправки настроек клона к ценности карты. */
function conventionKeep(ctx: Ctx, card: Card): number {
  const { k } = ctx;
  let extra = 0;
  // 37. Партнёр играет козырь — не сбрасывать берущие карты: туза и вторую десятку.
  if (on(ctx, 37) && k.trump && partnerOrdered(ctx) && !isTrump(card, k.strain)) {
    if (card.rank === 'A' || (card.rank === '10' && ofSuit(k.hand, card.suit).length === 2)) extra += 25;
  }
  // 63. На козырь партнёра десятки не сбрасывать.
  if (on(ctx, 63) && k.trump && partnerOrdered(ctx) && card.rank === '10' && !isTrump(card, k.strain)) {
    if (k.trick[0]?.card.suit === k.trump) extra += 30;
  }
  // 64. Без козыря бить десятку партнёра тузом только при терзе с тузом.
  if (on(ctx, 64) && !k.trump && k.declarers && card.rank === 'A' && k.trick.length > 0) {
    const ten = k.trick.some((p) => p.seat === k.partner && p.card.suit === card.suit && p.card.rank === '10');
    if (ten && !hasTopTerz(k, card.suit)) extra += 60;
  }
  // 38. Против капута без козыря не сбрасывать третьего короля (король и ещё две карты масти).
  if (on(ctx, 38) && !k.trump && k.capot && !k.declarers && guardsThirdKing(k, card.suit)) extra += 30;
  return extra;
}

/** Козырь назвал партнёр, даже если последнее слово в торге было за мной. */
function partnerOrdered({ k, order }: Ctx): boolean {
  return k.contract.declarer === k.partner || order?.owner === k.partner;
}

function hasTopTerz(k: Knowledge, suit: Suit): boolean {
  const hand = initialHand(k);
  return holds(hand, suit, 'A') && holds(hand, suit, 'K') && holds(hand, suit, 'Q');
}

function guardsThirdKing(k: Knowledge, suit: Suit): boolean {
  const cards = ofSuit(k.hand, suit);
  return cards.length >= 3 && holds(cards, suit, 'K');
}

function followConvention(ctx: Ctx): Card | null {
  const { k, legal } = ctx;
  const leader = k.trick[0].seat;
  const led = k.trick[0].card.suit;
  const winner = trickWinner(k.trick, k.strain);
  const winCard = k.trick.find((p) => p.seat === winner)!.card;
  const partnerWins = winner === k.partner;
  const risk = partnerWins ? chanceOpponentsBeat(k, winCard, led) : 1;

  // 19, 36. Партнёр заказал козырь и пошёл с козыря, а у меня козырей нет.
  if (k.trump && partnerOrdered(ctx) && leader === k.partner && led === k.trump) {
    if (!legal.some((c) => isTrump(c, k.strain))) {
      // 19. На первый козырь сбросить обратную масть к своему тузу (туз пик — сбросить крести).
      if (on(ctx, 19) && isFirstTrumpLead(k)) {
        const signal = reverseSuitSignal(ctx, legal);
        if (signal) return signal;
      }
      // 36. Сбросить голую десятку.
      if (on(ctx, 36) && partnerWins && risk < 0.4) {
        const bareTen = legal.find((c) => c.rank === '10' && ofSuit(k.hand, c.suit).length === 1);
        if (bareTen) return bareTen;
      }
    }
  }

  // 35. Противники играют козырь — на туза партнёра положить десятку.
  if (on(ctx, 35) && k.trump && !k.declarers && partnerWins && winCard.rank === 'A' && !isTrump(winCard, k.strain)) {
    const tens = legal.filter((c) => c.rank === '10' && !isTrump(c, k.strain));
    if (tens.length > 0 && risk < 0.4) return tens.find((c) => c.suit === led) ?? tens.find((c) => !isMaster(k, c)) ?? tens[0];
  }

  // 63. Играем мы — на туза партнёра отдать десятку этой масти; без козыря — если он показал терз с тузом.
  if (on(ctx, 63) && k.declarers && partnerWins && winCard.rank === 'A' && winCard.suit === led && led !== k.trump) {
    const ten = legal.find((c) => c.suit === led && c.rank === '10');
    if (ten && (k.trump ? risk < 0.4 : partnerAceSequenceSuits(k).includes(led))) return ten;
  }

  // 64. Терз с тузом — положить туза на десятку партнёра, чтобы открыть масть.
  if (on(ctx, 64) && !k.trump && k.declarers && partnerWins && winCard.rank === '10' && hasTopTerz(k, led)) {
    const ace = legal.find((c) => c.suit === led && c.rank === 'A');
    if (ace) return ace;
  }

  // 67. Играют соперники — на их короля всегда класть десятку.
  if (on(ctx, 67) && !k.declarers && !partnerWins && winCard.rank === 'K' && winCard.suit === led && led !== k.trump) {
    const ten = legal.find((c) => c.suit === led && c.rank === '10');
    if (ten) return ten;
  }

  // 31. Без козыря на 7-й взятке у партнёра два туза — не перебивать его, ход остаётся у него.
  if (on(ctx, 31) && !k.trump && k.trickIndex === 6 && partnerWins && partnerAces(k).length === 2) {
    const under = legal.filter((c) => trickWinner([...k.trick, { seat: k.me, card: c }], k.strain) === k.partner);
    if (under.length > 0) return cheapest(under, k.strain);
  }

  // 34 выключен — на взятку партнёра дорогие карты не сбрасываем.
  if (!on(ctx, 34) && partnerWins) {
    const under = legal.filter((c) => trickWinner([...k.trick, { seat: k.me, card: c }], k.strain) === k.partner);
    if (under.length > 0) return cheapest(under, k.strain);
  }
  return null;
}

function chanceOpponentsBeat(k: Knowledge, best: Card, led: Suit): number {
  let keep = 1;
  for (const seat of seatsAfterMe(k)) if (isOpponent(k, seat)) keep *= 1 - chanceBeats(k, seat, best, led);
  return 1 - keep;
}

/** Козырём ещё не заходили: эта взятка — первая с козыря. */
function isFirstTrumpLead(k: Knowledge): boolean {
  return k.view.tricks.slice(0, k.trickIndex).every((t) => t.cards[0]?.card.suit !== k.trump);
}

function reverseSuitSignal(ctx: Ctx, legal: Card[]): Card | null {
  const { k } = ctx;
  const aces = k.hand.filter((c) => c.rank === 'A' && !isTrump(c, k.strain));
  for (const ace of aces) {
    const target = reverseSuit(ace.suit);
    if (target === k.trump) continue;
    // 62. Длинную масть с десяткой не сбрасывать.
    if (on(ctx, 62) && holds(k.hand, target, '10') && ofSuit(k.hand, target).length >= 3) continue;
    const pool = legal.filter((c) => c.suit === target && c.rank !== 'A');
    if (pool.length > 0) return cheapest(pool, k.strain);
  }
  return null;
}

/** Невышедшие тузы, которые точно у партнёра. */
function partnerAces(k: Knowledge): Card[] {
  const aces = k.unseen.filter((c) => c.rank === 'A');
  return aces.every((c) => surelyHolds(k, k.partner, c)) ? aces : [];
}

// ───────────────────────────── заход ─────────────────────────────

function chooseLead(ctx: Ctx): Card {
  const { k } = ctx;
  if (k.capot && !k.declarers && k.tricksWon[k.team] === 0) return capotDefenceLead(ctx);
  if (k.trump) return k.declarers ? declarerTrumpLead(ctx) : defenderTrumpLead(ctx);
  return k.declarers ? declarerNoTrumpLead(ctx) : defenderNoTrumpLead(ctx);
}

function leadConvention(ctx: Ctx): Card | null {
  const { k } = ctx;
  const trumps = myTrumps(k);

  // 25. Я заказал козырь с валетом, потом партнёр заказал капут: сыграть валета и отдать ход на его девятку.
  if (on(ctx, 25) && k.trump && k.capot && k.contract.declarer === k.partner && bidStrain(k, k.me, k.trump)) {
    const jack = trumps.find((c) => c.rank === 'J');
    if (jack) return jack;
    const nine: Card = { suit: k.trump, rank: '9' };
    if (playedBy(k, k.me, { suit: k.trump, rank: 'J' }) && canHold(k, k.partner, nine) && trumps.length > 0) {
      return trumps[trumps.length - 1];
    }
  }

  // 39. Партнёр заказал капут без козыря: взять свои тузы и отдать ход ему.
  if (on(ctx, 39) && !k.trump && k.capot && k.contract.declarer === k.partner) {
    const aces = k.hand.filter((c) => c.rank === 'A');
    if (!on(ctx, 61)) return aces[0] ?? sideLead(ctx, k.hand);
    // 61. Взять все свои верные взятки и ходить в масть, которую заказывал партнёр.
    const masters = k.hand.filter((c) => isMaster(k, c));
    if (masters.length > 0) return strongest(masters, k.strain);
    const suit = lastBidSuit(k, k.partner);
    const cards = suit ? ofSuit(k.hand, suit) : [];
    return cards.length > 0 ? cheapest(cards, k.strain) : sideLead(ctx, k.hand);
  }

  // 28. Против капута после моего контра ходить в масть, которую я заказывал.
  if (on(ctx, 28) && k.capot && !k.declarers && k.trickIndex === 0 && saidContra(k, k.partner)) {
    const suit = lastBidSuit(k, k.partner);
    const cards = suit ? ofSuit(k.hand, suit) : [];
    if (cards.length > 0) return cards.find((c) => c.rank === 'A') ?? cheapest(cards, k.strain);
  }

  // 23. У партнёра терз с тузом — пойти десяткой этой масти.
  if (on(ctx, 23)) {
    for (const suit of partnerAceSequenceSuits(k)) {
      const ten = k.hand.find((c) => c.suit === suit && c.rank === '10');
      if (ten && sideSafety(k, suit) >= 0.5) return ten;
    }
  }

  const planned = k.capot ? null : k.declarers ? ownContractLead(ctx) : null;
  if (planned) return planned;

  if (k.trump && !k.declarers) {
    // 32. Партнёр зашёл, а взятку взял я — повторить его масть.
    if (on(ctx, 32) && k.trickIndex > 0) {
      const prev = k.view.tricks[k.trickIndex - 1];
      const suit = prev.cards[0].card.suit;
      if (prev.leader === k.partner && prev.winner === k.me && suit !== k.trump) {
        const cards = ofSuit(k.hand, suit);
        if (cards.length > 0) return masterOrLowest(k, cards);
      }
    }
    const opening = k.capot ? null : defenceLead(ctx);
    if (opening) return opening;
    // 33. Ходить с масти, в которой одна карта (чтобы потом бить козырем); 65 — только если козырей мало.
    if (on(ctx, 33) && trumps.length > 0 && !(on(ctx, 65) && trumps.length >= 3)) {
      const single = singleCardLead(k);
      if (single) return single;
    }
  }

  if (k.trump && k.declarers) {
    const opponentsHaveTrumps = opponentTrumps(k).length > 0;
    // 24. Партнёр поднял мою заявку на валета или девятку — отдать ему ход в козырях.
    if (on(ctx, 24) && k.contract.declarer === k.me && opponentsHaveTrumps && trumps.length > 0 && partnerRaisedMe(k)) {
      const top = [{ suit: k.trump, rank: 'J' }, { suit: k.trump, rank: '9' }] as Card[];
      if (top.some((c) => canHold(k, k.partner, c))) return trumps[trumps.length - 1];
    }
    if (!opponentsHaveTrumps) {
      // 21. Партнёр сбросил туза на мой козырь или показал терз с тузом — после козырей ходить в эту масть.
      if (on(ctx, 21)) {
        for (const suit of partnerAceSignals(k)) {
          const cards = ofSuit(k.hand, suit);
          if (cards.length > 0) return cheapest(cards, k.strain);
        }
      }
      // 20. Я заказал козырь: после козырей ходить в обратную масть к той, что партнёр сбросил на первый козырь.
      if (on(ctx, 20) && (k.contract.declarer === k.me || (on(ctx, 60) && ctx.order?.owner === k.me))) {
        const discard = on(ctx, 60) ? partnerRefusedSuits(k)[0] : partnerFirstTrumpDiscard(k);
        if (discard) {
          const cards = ofSuit(k.hand, reverseSuit(discard)).filter((c) => !isTrump(c, k.strain));
          if (cards.length > 0) return masterOrLowest(k, cards);
        }
      }
    }
  }

  // 31. Без козыря на 7-й взятке у партнёра два туза — отдать ему ход.
  if (on(ctx, 31) && !k.trump && k.trickIndex === 6) {
    for (const ace of partnerAces(k)) {
      const cards = ofSuit(k.hand, ace.suit);
      if (cards.length > 0) return cheapest(cards, k.strain);
    }
  }
  return null;
}

/** 55–60. Масть заказа назвал я: чем ходить, зависит от уровня заявки и от того, поддержал ли партнёр. */
function ownContractLead(ctx: Ctx): Card | null {
  const { k, order } = ctx;
  if (!order || order.owner !== k.me) return null;
  if (!k.trump) return ownNoTrumpLead(ctx, order);
  if (opponentTrumps(k).length > 0) {
    if (order.level > 8) return null;
    return order.support > 0 ? supportedTrumpLead(ctx, order) : lonelyTrumpLead(ctx);
  }
  // 59. Заказ от 9 без поддержки: козыри отобраны.
  return on(ctx, 59) && order.level > 8 && order.support === 0 ? afterTrumpsLead(ctx) : null;
}

/** 55. Заказал 8, партнёр не поддержал. */
function lonelyTrumpLead(ctx: Ctx): Card | null {
  const { k } = ctx;
  const trumps = myTrumps(k);
  if (!on(ctx, 55) || trumps.length === 0) return null;
  const start = ofSuit(initialHand(k), k.trump!);
  const jack = holds(start, k.trump!, 'J');
  const nine = holds(start, k.trump!, '9');
  if (start.length === 3 && jack !== nine) {
    // Козырь слабый: с козыря не ходить, взять туза и продолжить эту масть.
    const side = k.hand.filter((c) => !isTrump(c, k.strain));
    if (side.length === 0) return null;
    const started = ofSuit(side, myLastAceSuit(k) ?? k.trump!);
    if (started.length > 0) return masterOrLowest(k, started);
    const aces = side.filter((c) => c.rank === 'A');
    return aces.length > 0 ? longestSuitCard(k, aces) : sideLead(ctx, side);
  }
  if (start.length < 4) return null;
  // Валет: пойти с него и повторить козырь. Девятка: выбивать валета дамой, королём или десяткой.
  if (jack) return isMaster(k, trumps[0]) ? trumps[0] : trumps[trumps.length - 1];
  const jackOut = k.unseen.some((c) => c.suit === k.trump && c.rank === 'J');
  return nine && jackOut ? firstRank(trumps, ['Q', 'K', '10']) : null;
}

/** 56. Заказал 8, партнёр поддержал: у него валет или девятка. */
function supportedTrumpLead(ctx: Ctx, order: TeamOrder): Card | null {
  const { k } = ctx;
  const trumps = myTrumps(k);
  if (!on(ctx, 56) || trumps.length === 0) return null;
  const jack: Card = { suit: k.trump!, rank: 'J' };
  const strongRaise = order.support >= 2;
  if (strongRaise && holds(trumps, k.trump!, 'J')) return trumps[0];
  if (strongRaise && playedBy(k, k.me, jack)) {
    // Валет сыгран — отдать ход партнёру: в козырь на его девятку или в другую масть.
    return canHold(k, k.partner, { suit: k.trump!, rank: '9' }) ? trumps[trumps.length - 1] : sideLead(ctx, k.hand);
  }
  const ledTrump = k.view.tricks.some((t) => t.leader === k.me && t.cards[0]?.card.suit === k.trump);
  return ledTrump ? null : firstRank(trumps, ['10', 'K', 'Q', '8', '7']);
}

/** 59. Козыри отобраны: в масть, где игрок показал силу, иначе с короля, а голого туза придержать. */
function afterTrumpsLead(ctx: Ctx): Card | null {
  const { k } = ctx;
  const start = initialHand(k);
  const wanted = [...partnerTenSequenceSuits(k), ...partnerSuits(k)].filter((s) => holds(start, s, 'A'));
  for (const suit of wanted) {
    const cards = ofSuit(k.hand, suit);
    if (cards.length > 0) return masterOrLowest(k, cards);
  }
  const bareAce = k.hand.some((c) => c.rank === 'A' && !isTrump(c, k.strain) && ofSuit(k.hand, c.suit).length === 1);
  if (!bareAce || partnerAceSignals(k).length > 0) return null;
  const kings = k.hand.filter((c) => c.rank === 'K' && !isTrump(c, k.strain) && !holds(k.hand, c.suit, 'A'));
  return kings.length > 0 ? longestSuitCard(k, kings) : null;
}

/** 57, 58. Без козыря заказал я. */
function ownNoTrumpLead(ctx: Ctx, order: TeamOrder): Card | null {
  const { k } = ctx;
  const start = initialHand(k);
  if (hasLongSuit(start)) {
    if (!on(ctx, 57)) return null;
    // 57. Есть длинная масть: сначала тузы других мастей, потом она вся, затем отдать ход.
    const masters = k.hand.filter((c) => isMaster(k, c));
    const others = masters.filter((c) => !isLongSuit(start, c.suit));
    if (others.length > 0) return strongest(others, k.strain);
    return masters.length > 0 ? strongest(masters, k.strain) : null;
  }
  const aces = k.hand.filter((c) => c.rank === 'A');
  if (!on(ctx, 58)) return null;
  // 58. Партнёр не поддержал, а в масти туза четыре карты — туз и повтор масти.
  if (order.support === 0) {
    const started = myLastAceSuit(k);
    const cards = started ? ofSuit(k.hand, started) : [];
    if (cards.length > 0 && ofSuit(start, started!).length >= 4) return masterOrLowest(k, cards);
    const long = aces.find((c) => ofSuit(k.hand, c.suit).length >= 4);
    if (long) return long;
  }
  // С тузов не ходить: король другой масти, потом дама, из-под десятки — только королём.
  const pool = k.hand.filter((c) => !aces.some((a) => a.suit === c.suit));
  if (aces.length === 0 || pool.length === 0) return null;
  const kings = pool.filter((c) => c.rank === 'K');
  if (kings.length > 0) return longestSuitCard(k, kings);
  const noTen = pool.filter((c) => !holds(k.hand, c.suit, '10'));
  const queens = noTen.filter((c) => c.rank === 'Q');
  if (queens.length > 0) return longestSuitCard(k, queens);
  return noTen.length > 0 ? sideLead(ctx, noTen) : null;
}

/** 65, 66. Козырь заказали соперники. */
function defenceLead(ctx: Ctx): Card | null {
  const { k } = ctx;
  const trumps = myTrumps(k);
  if (on(ctx, 66) && k.trickIndex > 0) {
    // 66. Я взял тузом, а партнёр десятку не дал — повторить масть.
    const prev = k.view.tricks[k.trickIndex - 1];
    const led = prev.cards[0].card;
    const partnersTen = prev.cards.some((p) => p.seat === k.partner && p.card.rank === '10');
    if (prev.leader === k.me && prev.winner === k.me && led.rank === 'A' && led.suit !== k.trump && !partnersTen) {
      const cards = ofSuit(k.hand, led.suit);
      if (cards.length > 0) return masterOrLowest(k, cards);
    }
  }
  if (on(ctx, 65) && k.trickIndex === 0) {
    if (trumps.length > 0 && trumps.length <= 2) {
      const single = singleCardLead(k);
      if (single) return single;
    }
    // 65. Заказавший ходит сразу после меня — зайти в козырь, но не девяткой и не тузом.
    const low = trumps[trumps.length - 1];
    if (low && k.contract.declarer === seatsAfterMe(k)[0] && low.rank !== '9' && low.rank !== 'A') return low;
    if (trumps.length >= 3) {
      const suits = SUITS.filter((s) => s !== k.trump && ofSuit(k.hand, s).length > 0);
      const long = [...suits].sort((a, b) => ofSuit(k.hand, b).length - ofSuit(k.hand, a).length)[0];
      const suit = partnerSuits(k).find((s) => suits.includes(s)) ?? long;
      if (suit) return masterOrLowest(k, ofSuit(k.hand, suit));
    }
  }
  if (!on(ctx, 66)) return null;
  const aces = k.hand.filter((c) => c.rank === 'A' && !isTrump(c, k.strain) && sideSafety(k, c.suit) >= 0.5);
  return aces.length > 0 ? longestSuitCard(k, aces) : null;
}

/** 33. Одиночная карта: туз или дешёвая. */
function singleCardLead(k: Knowledge): Card | null {
  const singles = SUITS.filter((s) => s !== k.trump && ofSuit(k.hand, s).length === 1)
    .map((s) => ofSuit(k.hand, s)[0])
    .filter((c) => c.rank === 'A' || cardPoints(c, k.strain) < 4 || isMaster(k, c));
  if (singles.length === 0) return null;
  return singles.find((c) => c.rank === 'A') ?? cheapest(singles, k.strain);
}

function firstRank(cards: Card[], ranks: Card['rank'][]): Card | null {
  for (const rank of ranks) {
    const card = cards.find((c) => c.rank === rank);
    if (card) return card;
  }
  return null;
}

/** Масть, в которой я последний раз заходил с некозырного туза. */
function myLastAceSuit(k: Knowledge): Suit | null {
  const leads = k.view.tricks.filter((t) => t.leader === k.me && t.cards.length > 0).map((t) => t.cards[0].card);
  return leads.filter((c) => c.rank === 'A' && c.suit !== k.trump).at(-1)?.suit ?? null;
}

/** Масти, которые заказывал партнёр, кроме нынешнего козыря. */
function partnerSuits(k: Knowledge): Suit[] {
  const suits = k.bids.flatMap((b) => (b.seat === k.partner && b.strain !== 'NT' && b.strain !== k.trump ? [b.strain] : []));
  return [...new Set(suits)].reverse();
}

/** Мы заказали козырь. */
function declarerTrumpLead(ctx: Ctx): Card {
  const { k } = ctx;
  const trumps = myTrumps(k);
  const theirs = opponentTrumps(k);
  if (theirs.length > 0 && trumps.length > 0) {
    // Отбираем козыри у соперников: старшим, если он у меня, иначе маленьким — к партнёру
    // или чтобы выбить их старший козырь, пока у нас козырей не меньше.
    const top = trumps[0];
    if (isMaster(k, top)) return top;
    const master = strongest(higherUnseen(k, top), k.strain);
    const partnerHasMaster = chanceHasAny(k, k.partner, [master]);
    if (partnerHasMaster >= 0.5 || trumps.length >= Math.max(2, expectedOpponentTrumps(k))) {
      return trumps[trumps.length - 1];
    }
  }
  return cashMaster(ctx, theirs.length > 0 ? 0.55 : 0) ?? sideLead(ctx, k.hand);
}

/** Козырь заказали соперники. */
function defenderTrumpLead(ctx: Ctx): Card {
  const { k } = ctx;
  const cash = cashMaster(ctx, 0.5);
  if (cash) return cash;
  // Масть, которой нет у партнёра, — он перебьёт козырем.
  const partnerTrumps = k.unseen.some((c) => c.suit === k.trump && canHold(k, k.partner, c));
  if (partnerTrumps) {
    for (const suit of SUITS) {
      if (suit === k.trump || !k.voids[k.partner].has(suit)) continue;
      const cards = ofSuit(k.hand, suit);
      if (cards.length > 0) return cheapest(cards, k.strain);
    }
  }
  return sideLead(ctx, k.hand);
}

/** Мы играем без козыря. */
function declarerNoTrumpLead(ctx: Ctx): Card {
  const { k } = ctx;
  const masters = k.hand.filter((c) => isMaster(k, c));
  const losers = k.hand.filter((c) => !isMaster(k, c));
  if (masters.length > 0 && (k.capot || losers.length === 0 || !on(ctx, 26))) return richest(masters, k.strain);
  // 26. Отдать соперникам их взятки, а свои старшие карты сохранить на конец и взять последнюю взятку.
  return sideLead(ctx, losers.length > 0 ? losers : k.hand);
}

/** Без козыря играют соперники. */
function defenderNoTrumpLead(ctx: Ctx): Card {
  const { k } = ctx;
  const masters = k.hand.filter((c) => isMaster(k, c));
  // 8. Ходить с туза, нет туза — с короля, нет короля — с дамы.
  // 9. Без туза ходить с короля, если в этой масти есть десятка.
  const aces = k.hand.filter((c) => c.rank === 'A');
  if (on(ctx, 8) && aces.length > 0) return aces.find((c) => holds(k.hand, c.suit, '10')) ?? longestSuitCard(k, aces);
  if (masters.length > 0) return richest(masters, k.strain);
  const kings = k.hand.filter((c) => c.rank === 'K');
  if (on(ctx, 9) && aces.length === 0) {
    const kingTen = kings.find((c) => holds(k.hand, c.suit, '10'));
    if (kingTen) return kingTen;
  }
  if (on(ctx, 8)) {
    if (kings.length > 0) return longestSuitCard(k, kings);
    const queens = k.hand.filter((c) => c.rank === 'Q');
    if (queens.length > 0) return longestSuitCard(k, queens);
  }
  return sideLead(ctx, k.hand);
}

/** Против капута нужна одна взятка: ходим самой надёжной старшей картой. */
function capotDefenceLead(ctx: Ctx): Card {
  const { k } = ctx;
  const masters = k.hand.filter((c) => isMaster(k, c));
  if (masters.length > 0) {
    return masters.reduce((best, c) => (sideSafety(k, c.suit) > sideSafety(k, best.suit) ? c : best));
  }
  return sideLead(ctx, k.hand);
}

/** Взять взятку старшей некозырной картой, если её вряд ли перебьют. */
function cashMaster(ctx: Ctx, minSafety: number): Card | null {
  const { k } = ctx;
  const masters = k.hand.filter((c) => !isTrump(c, k.strain) && isMaster(k, c) && sideSafety(k, c.suit) >= minSafety);
  return masters.length > 0 ? richest(masters, k.strain) : null;
}

/**
 * Заход, когда верных взяток нет: младшая карта из масти, где старшая может быть у партнёра
 * или где партнёр перебьёт козырем; дорогие и прикрывающие карты бережём.
 */
function sideLead(ctx: Ctx, pool: Card[]): Card {
  const { k } = ctx;
  const side = pool.filter((c) => !isTrump(c, k.strain));
  const cards = side.length > 0 ? side : pool;
  const avoid = avoidedSuits(ctx);
  const partnerTrumps = !!k.trump && k.unseen.some((c) => c.suit === k.trump && canHold(k, k.partner, c));
  let best = cards[0];
  let bestScore = -Infinity;
  for (const card of cards) {
    let score = -cardPoints(card, k.strain) - 0.6 * keepValue(ctx, card) - 0.05 * cardPower(card, k.strain);
    const above = higherUnseen(k, card);
    if (above.length > 0) {
      const top = strongest(above, k.strain);
      score += 5 * chanceHasAny(k, k.partner, [top]);
    }
    if (k.trump && card.suit !== k.trump) {
      if (partnerTrumps && k.voids[k.partner].has(card.suit)) score += 6;
      const ruffed = SEATS.some((s) => isOpponent(k, s) && k.voids[s].has(card.suit) && k.trumpCeiling[s] >= 0);
      if (ruffed) score -= 3;
    }
    if (avoid.has(card.suit)) score -= 15;
    if (on(ctx, 38) && !k.trump && k.capot && !k.declarers && guardsThirdKing(k, card.suit)) score -= 30;
    if (score > bestScore) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}

/** 20, 22. Не ходить в масть, которую партнёр сбросил на первый козырь. */
function avoidedSuits(ctx: Ctx): Set<Suit> {
  const { k } = ctx;
  // 60. То же и без козыря, а сброс туза — не отказ от масти.
  if (on(ctx, 60) && k.declarers) return new Set(partnerRefusedSuits(k));
  const avoid = new Set<Suit>();
  if (k.trump && k.declarers && (on(ctx, 20) || on(ctx, 22))) {
    const discard = partnerFirstTrumpDiscard(k);
    if (discard) avoid.add(discard);
  }
  return avoid;
}

// ───────────────────────────── вспомогательное ─────────────────────────────

/** Сколько козырей в среднем осталось у соперников. */
function expectedOpponentTrumps(k: Knowledge): number {
  let sum = 0;
  for (const card of opponentTrumps(k)) {
    let all = 0;
    let theirs = 0;
    for (const seat of SEATS) {
      if (!canHold(k, seat, card)) continue;
      all += k.view.handSizes[seat];
      if (isOpponent(k, seat)) theirs += k.view.handSizes[seat];
    }
    sum += theirs / all;
  }
  return sum;
}

function masterOrLowest(k: Knowledge, cards: Card[]): Card {
  const master = cards.find((c) => isMaster(k, c));
  return master ?? cheapest(cards, k.strain);
}

function longestSuitCard(k: Knowledge, cards: Card[]): Card {
  return cards.reduce((best, c) => (ofSuit(k.hand, c.suit).length > ofSuit(k.hand, best.suit).length ? c : best));
}
