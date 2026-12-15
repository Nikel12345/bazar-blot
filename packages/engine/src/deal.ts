import { STRAINS, cardPoints, cardId, isTrump, sameCard, type Card } from './cards';
import { bidValuesAbove, sameCall, type Bid, type Call, type Contract } from './bidding';
import { BLOT_POINTS, findBlotSeat, resolveDeclarations, type Declarations } from './combinations';
import { legalCards, trickWinner, type PlayedCard, type Trick } from './play';
import { LAST_TRICK_POINTS, TRICKS_PER_DEAL, scoreDeal, type DealResult, type Pair } from './scoring';
import { nextSeat, partnerOf, seatsFrom, teamOf, type Seat } from './seats';

export const HAND_SIZE = 8;

/**
 * bidding — торг, playing — розыгрыш, finished — раздача сыграна и подсчитана,
 * redeal — все спасовали, нужна пересдача.
 */
export type DealPhase = 'bidding' | 'playing' | 'finished' | 'redeal';

export type PlayAction = { type: 'play'; seat: Seat; card: Card };
export type Action = Call | PlayAction;

export interface BiddingState {
  calls: Call[];
  high: Bid | null;
  /** Кто сказал контр / реконтр на текущую высшую заявку. */
  contra: Seat | null;
  recontra: Seat | null;
  /** Пасов подряд после последней заявки. */
  passesInRow: number;
  /** Очередь игроков, которым сейчас предлагается «добавить заказ». */
  addOffer: Seat[] | null;
  /** Каждая команда получает предложение «добавить заказ» не больше одного раза за раздачу. */
  addOfferUsed: [boolean, boolean];
}

export interface DealState {
  dealer: Seat;
  /** Сидит после сдающего: первым торгуется и первым ходит. */
  firstPlayer: Seat;
  phase: DealPhase;
  /** Чей ход (в торге или розыгрыше); null, когда раздача окончена. */
  turn: Seat | null;
  initialHands: Card[][];
  hands: Card[][];
  bidding: BiddingState;
  contract: Contract | null;
  declarations: Declarations | null;
  blotSeat: Seat | null;
  /** Сыгранные взятки; последняя может быть ещё не закончена. */
  tricks: Trick[];
  result: DealResult | null;
}

export class IllegalActionError extends Error {
  override name = 'IllegalActionError';
}

/** Раздача по правилам: 3-2-3 карты каждому, начиная с игрока после сдающего. */
export function createDeal(dealer: Seat, deck: readonly Card[]): DealState {
  if (deck.length !== HAND_SIZE * 4) throw new Error(`В колоде должно быть 32 карты, а не ${deck.length}`);
  const hands: Card[][] = [[], [], [], []];
  let pos = 0;
  for (const packet of [3, 2, 3]) {
    for (const seat of seatsFrom(nextSeat(dealer))) {
      hands[seat].push(...deck.slice(pos, pos + packet));
      pos += packet;
    }
  }
  return dealFromHands(dealer, hands);
}

/** Раздача с заранее известными руками (для тестов, отладки, восстановления партии). */
export function dealFromHands(dealer: Seat, hands: readonly (readonly Card[])[]): DealState {
  if (hands.length !== 4 || hands.some((h) => h.length !== HAND_SIZE)) {
    throw new Error('Нужно 4 руки по 8 карт');
  }
  const ids = new Set(hands.flat().map(cardId));
  if (ids.size !== HAND_SIZE * 4) throw new Error('Карты в руках повторяются');

  const firstPlayer = nextSeat(dealer);
  return {
    dealer,
    firstPlayer,
    phase: 'bidding',
    turn: firstPlayer,
    initialHands: hands.map((h) => [...h]),
    hands: hands.map((h) => [...h]),
    bidding: {
      calls: [],
      high: null,
      contra: null,
      recontra: null,
      passesInRow: 0,
      addOffer: null,
      addOfferUsed: [false, false],
    },
    contract: null,
    declarations: null,
    blotSeat: null,
    tricks: [],
    result: null,
  };
}

export function currentTrick(deal: DealState): Trick | null {
  return deal.tricks.length > 0 ? deal.tricks[deal.tricks.length - 1] : null;
}

/**
 * Что может сделать игрок в торге.
 * Заявка и пас — только в свой ход. Контр и реконтр — в любой момент торга, вне очереди.
 */
export function legalCalls(deal: DealState, seat: Seat): Call[] {
  if (deal.phase !== 'bidding') return [];
  const { high, contra, recontra } = deal.bidding;
  const calls: Call[] = [];
  if (seat === deal.turn) {
    calls.push({ type: 'pass', seat });
    for (const value of bidValuesAbove(high?.value ?? null)) {
      for (const strain of STRAINS) calls.push({ type: 'bid', seat, value, strain });
    }
  }
  if (high && contra === null && teamOf(seat) !== teamOf(high.seat)) {
    calls.push({ type: 'contra', seat });
  }
  if (high && contra !== null && recontra === null && teamOf(seat) === teamOf(high.seat)) {
    calls.push({ type: 'recontra', seat });
  }
  return calls;
}

/** Все допустимые действия игрока прямо сейчас. */
export function legalActions(deal: DealState, seat: Seat): Action[] {
  if (deal.phase === 'bidding') return legalCalls(deal, seat);
  if (deal.phase === 'playing' && seat === deal.turn) {
    const trick = currentTrick(deal)!;
    return legalCards(deal.hands[seat], trick.cards, deal.contract!.strain, seat).map(
      (card): PlayAction => ({ type: 'play', seat, card }),
    );
  }
  return [];
}

/** Применяет действие и возвращает новое состояние; исходное не меняется. */
export function applyAction(deal: DealState, action: Action): DealState {
  const next = structuredClone(deal);
  if (action.type === 'play') applyPlay(next, action);
  else applyCall(next, action);
  return next;
}

function applyCall(deal: DealState, call: Call): void {
  if (!legalCalls(deal, call.seat).some((c) => sameCall(c, call))) {
    throw new IllegalActionError(`Недопустимое действие в торге: ${JSON.stringify(call)}`);
  }
  const b = deal.bidding;
  const normalized: Call =
    call.type === 'bid'
      ? { type: 'bid', seat: call.seat, value: call.value, strain: call.strain }
      : { type: call.type, seat: call.seat };
  b.calls.push(normalized);

  switch (call.type) {
    case 'bid': {
      b.addOffer = null;
      b.high = { seat: call.seat, value: call.value, strain: call.strain };
      b.contra = null;
      b.recontra = null;
      b.passesInRow = 0;
      deal.turn = nextSeat(call.seat);
      return;
    }
    case 'pass': {
      if (b.addOffer) {
        b.addOffer.shift();
        if (b.addOffer.length > 0) deal.turn = b.addOffer[0];
        else {
          b.addOffer = null;
          finishBidding(deal);
        }
        return;
      }
      b.passesInRow++;
      deal.turn = nextSeat(call.seat);
      if (!b.high) {
        if (b.passesInRow === 4) {
          deal.phase = 'redeal';
          deal.turn = null;
        }
        return;
      }
      if (b.passesInRow === 3) {
        const team = teamOf(b.high.seat);
        if (!b.addOfferUsed[team] && b.high.value !== 'capot') {
          // «Добавить заказ»: команда-победитель торга один раз может поднять свою заявку.
          b.addOfferUsed[team] = true;
          b.addOffer = [b.high.seat, partnerOf(b.high.seat)];
          deal.turn = b.high.seat;
        } else {
          finishBidding(deal);
        }
      }
      return;
    }
    case 'contra':
      b.contra = call.seat;
      return;
    case 'recontra':
      b.recontra = call.seat;
      finishBidding(deal);
      return;
  }
}

function finishBidding(deal: DealState): void {
  const b = deal.bidding;
  const high = b.high!;
  deal.contract = {
    declarer: high.seat,
    team: teamOf(high.seat),
    value: high.value,
    strain: high.strain,
    contra: b.contra !== null,
    recontra: b.recontra !== null,
  };
  deal.declarations = resolveDeclarations(deal.initialHands, high.strain, deal.firstPlayer);
  deal.blotSeat = findBlotSeat(deal.initialHands, high.strain);
  deal.phase = 'playing';
  deal.turn = deal.firstPlayer;
  deal.tricks = [{ leader: deal.firstPlayer, cards: [], winner: null }];
}

function applyPlay(deal: DealState, action: PlayAction): void {
  if (deal.phase !== 'playing' || deal.turn !== action.seat) {
    throw new IllegalActionError(`Сейчас не ход игрока ${action.seat}`);
  }
  const seat = action.seat;
  const strain = deal.contract!.strain;
  const trick = currentTrick(deal)!;
  const hand = deal.hands[seat];
  const legal = legalCards(hand, trick.cards, strain, seat);
  if (!legal.some((c) => sameCard(c, action.card))) {
    throw new IllegalActionError(`Этой картой ходить нельзя: ${JSON.stringify(action.card)}`);
  }

  const index = hand.findIndex((c) => sameCard(c, action.card));
  const [card] = hand.splice(index, 1);
  const played: PlayedCard = { seat, card };
  if (deal.blotSeat === seat && isTrump(card, strain) && (card.rank === 'K' || card.rank === 'Q')) {
    const pairRank = card.rank === 'K' ? 'Q' : 'K';
    const pairInHand = hand.some((c) => c.suit === card.suit && c.rank === pairRank);
    played.announce = pairInHand ? 'blot' : 'reblot';
  }
  trick.cards.push(played);

  if (trick.cards.length < 4) {
    deal.turn = nextSeat(seat);
    return;
  }
  trick.winner = trickWinner(trick.cards, strain);
  if (deal.tricks.length === TRICKS_PER_DEAL) {
    deal.phase = 'finished';
    deal.turn = null;
    deal.result = computeDealResult(deal);
    return;
  }
  deal.tricks.push({ leader: trick.winner, cards: [], winner: null });
  deal.turn = trick.winner;
}

function computeDealResult(deal: DealState): DealResult {
  const contract = deal.contract!;
  const points: Pair = [0, 0];
  const tricksWon: Pair = [0, 0];
  deal.tricks.forEach((trick, i) => {
    const team = teamOf(trick.winner!);
    tricksWon[team]++;
    points[team] += trick.cards.reduce((sum, p) => sum + cardPoints(p.card, contract.strain), 0);
    if (i === TRICKS_PER_DEAL - 1) points[team] += LAST_TRICK_POINTS;
  });
  const blotPoints: Pair = [0, 0];
  if (deal.blotSeat !== null) blotPoints[teamOf(deal.blotSeat)] = BLOT_POINTS;
  return scoreDeal({
    contract,
    cardPoints: points,
    tricksWon,
    comboPoints: [...deal.declarations!.points],
    blotPoints,
  });
}
