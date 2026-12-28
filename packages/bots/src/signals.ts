import { bidRank, cardPower, isTrump, partnerOf, sameCard, teamOf, type Card, type Seat, type Suit } from '@blot/engine';
import { ofSuit } from './cards';
import type { Knowledge } from './knowledge';

/** Что сказали заявки, сбросы и показанные комбинации: договорённости игрока и клона. */

export function myTrumps(k: Knowledge): Card[] {
  if (!k.trump) return [];
  return ofSuit(k.hand, k.trump).sort((a, b) => cardPower(b, k.strain) - cardPower(a, k.strain));
}

export function bidStrain(k: Knowledge, seat: Seat, strain: Suit): boolean {
  return k.bids.some((b) => b.seat === seat && b.strain === strain);
}

export function lastBidSuit(k: Knowledge, seat: Seat): Suit | null {
  for (let i = k.bids.length - 1; i >= 0; i--) {
    const b = k.bids[i];
    if (b.seat === seat && b.strain !== 'NT') return b.strain;
  }
  return null;
}

export function saidContra(k: Knowledge, seat: Seat): boolean {
  return k.view.bidding.calls.some((c) => c.type === 'contra' && c.seat === seat);
}

/** Партнёр поддержал мою заявку в той же масти (пп. 15, 16: у него валет или девятка). */
export function partnerRaisedMe(k: Knowledge): boolean {
  const mine = k.bids.findIndex((b) => b.seat === k.me && b.strain === k.trump);
  return mine >= 0 && k.bids.slice(mine + 1).some((b) => b.seat === k.partner && b.strain === k.trump);
}

export function playedBy(k: Knowledge, seat: Seat, card: Card): boolean {
  return k.view.tricks.some((t) => t.cards.some((p) => p.seat === seat && sameCard(p.card, card)));
}

/** Масть, которую партнёр сбросил на первый заход нашей команды с козыря. */
export function partnerFirstTrumpDiscard(k: Knowledge): Suit | null {
  const trick = k.view.tricks.find((t) => t.cards[0]?.card.suit === k.trump && teamOf(t.leader) === k.team);
  const discard = trick?.cards.find((p) => p.seat === k.partner);
  return discard && !isTrump(discard.card, k.strain) ? discard.card.suit : null;
}

/** 21. Масти, где партнёр сбросил туза на наш козырь или показал терз с тузом. */
export function partnerAceSignals(k: Knowledge): Suit[] {
  const suits = new Set<Suit>(partnerAceSequenceSuits(k));
  for (const trick of k.view.tricks) {
    if (trick.cards[0]?.card.suit !== k.trump || teamOf(trick.leader) !== k.team) continue;
    const p = trick.cards.find((c) => c.seat === k.partner);
    if (p && p.card.rank === 'A' && !isTrump(p.card, k.strain)) suits.add(p.card.suit);
  }
  return [...suits];
}

/** Масти показанных партнёром последовательностей до туза (терз, 50, 100 с тузом). */
export function partnerAceSequenceSuits(k: Knowledge): Suit[] {
  const suits: Suit[] = [];
  for (const { seat, combo } of k.view.shownCombos ?? []) {
    if (seat !== k.partner || combo.kind === 'kare' || combo.suit === null || combo.top !== 'A') continue;
    if (combo.suit !== k.trump) suits.push(combo.suit);
  }
  return suits;
}

/** Кто в нашей команде первым назвал масть заказа, на каком уровне и поддержал ли партнёр. */
export interface TeamOrder {
  owner: Seat;
  /** 8, 9, 10…: первая заявка, а если она перебивала соперника — 8 плюс лишние ступени. */
  level: number;
  /** На сколько партнёр поднял заявку; 0 — не поддержал. */
  support: number;
}

export function teamOrder(k: Knowledge): TeamOrder | null {
  if (!k.declarers) return null;
  let order: TeamOrder | null = null;
  k.bids.forEach((bid, i) => {
    if (bid.strain !== k.strain || teamOf(bid.seat) !== k.team) return;
    const before = i > 0 ? bidRank(k.bids[i - 1].value) : null;
    const value = bidRank(bid.value);
    if (!order) order = { owner: bid.seat, level: before === null ? value : 7 + value - before, support: 0 };
    else if (bid.seat === partnerOf(order.owner) && order.support === 0) order.support = value - before!;
  });
  return order;
}

/** Мои восемь карт в начале розыгрыша. */
export function initialHand(k: Knowledge): Card[] {
  return [...k.hand, ...k.view.tricks.flatMap((t) => t.cards.filter((p) => p.seat === k.me).map((p) => p.card))];
}

/** Масти, которые партнёр первым сбросил на мой козырь или на мою масть без козыря: туда не ходить. Сброс туза — наоборот, приглашение. */
export function partnerRefusedSuits(k: Knowledge): Suit[] {
  const suits: Suit[] = [];
  for (const trick of k.view.tricks) {
    const led = trick.cards[0]?.card.suit;
    if (!led || teamOf(trick.leader) !== k.team || trick.leader === k.partner) continue;
    if (k.trump && led !== k.trump) continue;
    const discard = trick.cards.find((p) => p.seat === k.partner)?.card;
    if (!discard || discard.suit === led || isTrump(discard, k.strain)) continue;
    if (discard.rank !== 'A') suits.push(discard.suit);
    break;
  }
  return suits;
}

/** Масти, где у партнёра показана последовательность с десяткой, но без туза. */
export function partnerTenSequenceSuits(k: Knowledge): Suit[] {
  return (k.view.shownCombos ?? []).flatMap(({ seat, combo }) =>
    seat === k.partner && combo.suit !== null && combo.suit !== k.trump && combo.top !== 'A' && combo.cards.some((c) => c.rank === '10')
      ? [combo.suit]
      : [],
  );
}
