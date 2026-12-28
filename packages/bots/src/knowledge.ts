import {
  SEATS,
  cardId,
  cardPoints,
  cardPower,
  createDeck,
  isTrump,
  partnerOf,
  seatsFrom,
  teamOf,
  trickWinner,
  type Bid,
  type Card,
  type Contract,
  type PlayedCard,
  type PlayerView,
  type Seat,
  type Strain,
  type Suit,
  type Team,
} from '@blot/engine';

const DECK = createDeck();
const NO_LIMIT = 99;

/**
 * Что бот знает в розыгрыше. Строится только из PlayerView — того, что видит игрок за столом:
 * своя рука, сыгранные карты, торг, показанные комбинации и объявленный блот.
 */
export interface Knowledge {
  view: PlayerView;
  me: Seat;
  partner: Seat;
  team: Team;
  hand: Card[];
  contract: Contract;
  strain: Strain;
  trump: Suit | null;
  /** Заказ играет наша команда. */
  declarers: boolean;
  capot: boolean;
  /** Номер текущей взятки, с нуля. */
  trickIndex: number;
  /** Карты, которые уже лежат в текущей взятке. */
  trick: PlayedCard[];
  /** Карты на руках у остальных трёх игроков. */
  unseen: Card[];
  played: Set<string>;
  /** Масти, которых у игрока точно нет. */
  voids: Set<Suit>[];
  /** Сильнее козыря какой силы у игрока точно нет; -1 — козырей нет совсем. */
  trumpCeiling: number[];
  /** Чужие карты, про которые известно, у кого они: показанные комбинации и пара к блоту. */
  known: Map<string, Seat>;
  /** Очки карт во взятках по командам (без 10 за последнюю). */
  points: [number, number];
  tricksWon: [number, number];
  bids: Bid[];
}

export function buildKnowledge(view: PlayerView): Knowledge {
  const contract = view.contract;
  if (!contract) throw new Error('Розыгрыш без заказа');
  const strain = contract.strain;
  const trump = strain === 'NT' ? null : strain;
  const me = view.seat;
  const played = new Set<string>();
  const voids = SEATS.map(() => new Set<Suit>());
  const trumpCeiling = SEATS.map(() => NO_LIMIT);
  const points: [number, number] = [0, 0];
  const tricksWon: [number, number] = [0, 0];

  for (const trick of view.tricks) {
    const cards = trick.cards;
    cards.forEach((p, i) => {
      played.add(cardId(p.card));
      if (i > 0) learnFromPlay(cards.slice(0, i), p, strain, voids, trumpCeiling);
    });
    if (trick.winner !== null) {
      const team = teamOf(trick.winner);
      tricksWon[team]++;
      points[team] += cards.reduce((sum, p) => sum + cardPoints(p.card, strain), 0);
    }
  }
  if (trump) SEATS.forEach((seat) => trumpCeiling[seat] < 0 && voids[seat].add(trump));

  const known = new Map<string, Seat>();
  for (const { seat, combo } of view.shownCombos ?? []) {
    if (seat === me) continue;
    for (const card of combo.cards) if (!played.has(cardId(card))) known.set(cardId(card), seat);
  }
  if (trump) {
    for (const trick of view.tricks) {
      for (const p of trick.cards) {
        if (p.announce !== 'blot' || p.seat === me) continue;
        const pair: Card = { suit: trump, rank: p.card.rank === 'K' ? 'Q' : 'K' };
        if (!played.has(cardId(pair))) known.set(cardId(pair), p.seat);
      }
    }
  }

  const handIds = new Set(view.hand.map(cardId));
  const current = view.tricks[view.tricks.length - 1];
  return {
    view,
    me,
    partner: partnerOf(me),
    team: teamOf(me),
    hand: view.hand,
    contract,
    strain,
    trump,
    declarers: contract.team === teamOf(me),
    capot: contract.value === 'capot',
    trickIndex: view.tricks.length - 1,
    trick: current && current.winner === null ? current.cards : [],
    unseen: DECK.filter((c) => !played.has(cardId(c)) && !handIds.has(cardId(c))),
    played,
    voids,
    trumpCeiling,
    known,
    points,
    tricksWon,
    bids: view.bidding.calls.flatMap((c) => (c.type === 'bid' ? [{ seat: c.seat, value: c.value, strain: c.strain }] : [])),
  };
}

/**
 * Выводы из хода `p` по правилам: не пошёл в масть — масти нет;
 * не перебил козырь соперника — старших козырей нет (младшие могут быть: класть их не обязательно);
 * не козырнул, когда козырей на столе не было, — козырей нет совсем.
 */
function learnFromPlay(
  before: PlayedCard[],
  p: PlayedCard,
  strain: Strain,
  voids: Set<Suit>[],
  ceiling: number[],
): void {
  const led = before[0].card.suit;
  const trump = strain === 'NT' ? null : strain;
  const topTrump = Math.max(-1, ...before.filter((b) => isTrump(b.card, strain)).map((b) => cardPower(b.card, strain)));
  const lowerTrump = isTrump(p.card, strain) && cardPower(p.card, strain) < topTrump;

  if (p.card.suit === led) {
    if (led === trump && lowerTrump) ceiling[p.seat] = Math.min(ceiling[p.seat], topTrump);
    return;
  }
  voids[p.seat].add(led);
  if (trump === null) return;
  if (led === trump) {
    ceiling[p.seat] = -1;
    return;
  }
  const mustTrump = teamOf(trickWinner(before, strain)) !== teamOf(p.seat);
  if (!mustTrump) return;
  if (!isTrump(p.card, strain) || lowerTrump) ceiling[p.seat] = Math.min(ceiling[p.seat], topTrump);
}

/** Может ли у игрока быть эта карта. */
export function canHold(k: Knowledge, seat: Seat, card: Card): boolean {
  if (seat === k.me || k.view.handSizes[seat] === 0) return false;
  const id = cardId(card);
  if (k.played.has(id) || k.hand.some((c) => c.suit === card.suit && c.rank === card.rank)) return false;
  const holder = k.known.get(id);
  if (holder !== undefined) return holder === seat;
  if (k.voids[seat].has(card.suit)) return false;
  if (card.suit === k.trump && cardPower(card, k.strain) > k.trumpCeiling[seat]) return false;
  return true;
}

/** Карта точно у этого игрока: известна или больше её держать некому. */
export function surelyHolds(k: Knowledge, seat: Seat, card: Card): boolean {
  if (!canHold(k, seat, card)) return false;
  if (k.known.get(cardId(card)) === seat) return true;
  return SEATS.every((s) => s === seat || !canHold(k, s, card));
}

/** Вероятность, что у игрока есть хотя бы одна из карт `targets` (гипергеометрическая оценка). */
export function chanceHasAny(k: Knowledge, seat: Seat, targets: readonly Card[]): number {
  const mine = targets.filter((c) => canHold(k, seat, c));
  if (mine.length === 0) return 0;
  if (mine.some((c) => surelyHolds(k, seat, c))) return 1;
  let pool = 0;
  let sure = 0;
  for (const c of k.unseen) {
    if (!canHold(k, seat, c)) continue;
    if (surelyHolds(k, seat, c)) sure++;
    else pool++;
  }
  const size = k.view.handSizes[seat] - sure;
  if (size <= 0) return 0;
  if (size >= pool) return 1;
  let none = 1;
  for (let i = 0; i < size; i++) none *= Math.max(0, pool - mine.length - i) / (pool - i);
  return 1 - none;
}

/** Старше этой карты в её масти никого не осталось. */
export function isMaster(k: Knowledge, card: Card): boolean {
  return higherUnseen(k, card).length === 0;
}

export function higherUnseen(k: Knowledge, card: Card): Card[] {
  const power = cardPower(card, k.strain);
  return k.unseen.filter((c) => c.suit === card.suit && cardPower(c, k.strain) > power);
}

export function isOpponent(k: Knowledge, seat: Seat): boolean {
  return teamOf(seat) !== k.team;
}

/** Козыри, которые ещё могут быть у соперников. */
export function opponentTrumps(k: Knowledge): Card[] {
  if (!k.trump) return [];
  return k.unseen.filter(
    (c) => c.suit === k.trump && SEATS.some((s) => isOpponent(k, s) && canHold(k, s, c)),
  );
}

/** Кто ещё будет ходить в текущей взятке после меня. */
export function seatsAfterMe(k: Knowledge): Seat[] {
  if (k.trick.length === 0) return seatsFrom(k.me).slice(1);
  const order = seatsFrom(k.trick[0].seat);
  return order.slice(order.indexOf(k.me) + 1);
}

export function trickPoints(cards: readonly PlayedCard[], strain: Strain): number {
  return cards.reduce((sum, p) => sum + cardPoints(p.card, strain), 0);
}
