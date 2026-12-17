import { STRAINS, cardPoints, cardId, isTrump, sameCard, type Card } from './cards';
import { bidValuesAbove, sameCall, type Bid, type Call, type Contract } from './bidding';
import { BLOT_POINTS, findBlotSeat, findCombinations, resolveDeclarations, type Declarations } from './combinations';
import { legalCards, trickWinner, type PlayedCard, type Trick } from './play';
import { LAST_TRICK_POINTS, TRICKS_PER_DEAL, scoreDeal, type DealResult, type Pair } from './scoring';
import { nextSeat, seatsFrom, teamOf, type Seat } from './seats';

export const HAND_SIZE = 8;

/**
 * bidding — торг, playing — розыгрыш, finished — раздача сыграна и подсчитана,
 * redeal — все спасовали, нужна пересдача.
 */
export type DealPhase = 'bidding' | 'playing' | 'finished' | 'redeal';

export type PlayAction = { type: 'play'; seat: Seat; card: Card };
/** Перед первым ходом игрок с комбинацией решает, объявлять ли её. */
export type DeclareAction = { type: 'declare'; seat: Seat; declare: boolean };
export type Action = Call | PlayAction | DeclareAction;

export interface BiddingState {
  calls: Call[];
  high: Bid | null;
  /** Кто сказал контр / реконтр на текущую высшую заявку. */
  contra: Seat | null;
  recontra: Seat | null;
  /** Пасов подряд после последней заявки. */
  passesInRow: number;
  /**
   * «Добавить заказ»: после трёх пасов заказавший может поднять свою заявку или спасовать.
   * Поднял — торг идёт дальше по кругу, и после новых трёх пасов предложение повторяется.
   */
  addOffer: Seat[] | null;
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
  /** Решение каждого игрока на первой взятке: объявил комбинацию (true), нет (false), ещё не решал (null). */
  declared: (boolean | null)[];
  /** Комбинации объявивших; считаются, когда закончилась первая взятка. */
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
    },
    contract: null,
    declared: [null, null, null, null],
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

/** Есть ли у игрока что объявить, и не решил ли он это уже. */
export function mustDecideDeclaration(deal: DealState, seat: Seat): boolean {
  if (deal.phase !== 'playing' || deal.tricks.length !== 1 || deal.declared[seat] !== null) return false;
  return findCombinations(deal.initialHands[seat], deal.contract!.strain).length > 0;
}

/** Все допустимые действия игрока прямо сейчас. */
export function legalActions(deal: DealState, seat: Seat): Action[] {
  if (deal.phase === 'bidding') return legalCalls(deal, seat);
  if (deal.phase === 'playing' && seat === deal.turn && mustDecideDeclaration(deal, seat)) {
    return [
      { type: 'declare', seat, declare: true },
      { type: 'declare', seat, declare: false },
    ];
  }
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
  else if (action.type === 'declare') applyDeclare(next, action);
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
        // Заказавший не стал поднимать заявку — торг окончен.
        b.addOffer = null;
        finishBidding(deal);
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
        if (b.high.value === 'capot') {
          finishBidding(deal);
        } else {
          b.addOffer = [b.high.seat];
          deal.turn = b.high.seat;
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
  deal.declared = [null, null, null, null];
  deal.declarations = null;
  deal.blotSeat = findBlotSeat(deal.initialHands, high.strain);
  deal.phase = 'playing';
  deal.turn = deal.firstPlayer;
  deal.tricks = [{ leader: deal.firstPlayer, cards: [], winner: null }];
}

function applyDeclare(deal: DealState, action: DeclareAction): void {
  if (deal.turn !== action.seat || !mustDecideDeclaration(deal, action.seat)) {
    throw new IllegalActionError(`Игроку ${action.seat} сейчас нечего объявлять`);
  }
  deal.declared[action.seat] = action.declare;
}

/** Засчитываются только комбинации тех, кто их объявил. */
function resolveFirstTrickDeclarations(deal: DealState): void {
  const hands = deal.initialHands.map((hand, seat) => (deal.declared[seat] ? hand : []));
  deal.declarations = resolveDeclarations(hands, deal.contract!.strain, deal.firstPlayer);
}

function applyPlay(deal: DealState, action: PlayAction): void {
  if (deal.phase !== 'playing' || deal.turn !== action.seat) {
    throw new IllegalActionError(`Сейчас не ход игрока ${action.seat}`);
  }
  const seat = action.seat;
  // Пошёл, не решив, — комбинация объявляется (так же сайт поступает с игроком, у которого вышло время).
  if (mustDecideDeclaration(deal, seat)) deal.declared[seat] = true;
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
  if (deal.tricks.length === 1) resolveFirstTrickDeclarations(deal);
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
