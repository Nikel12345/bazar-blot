import type { Card } from './cards';
import type { BiddingState, Action, DealPhase, DealState } from './deal';
import { legalActions } from './deal';
import type { Contract } from './bidding';
import { bestCombination, findCombinations, type ComboKind, type Combination } from './combinations';
import type { Trick } from './play';
import type { DealResult } from './scoring';
import { seatsFrom, teamOf, type Seat, type Team } from './seats';

/** Объявление на первой взятке: игрок объявил лучшую комбинацию (её тип видят все). */
export interface Announcement {
  seat: Seat;
  kind: ComboKind;
  points: number;
}

export interface ShownCombo {
  seat: Seat;
  combo: Combination;
}

/**
 * То, что видит конкретный игрок: свои карты, число карт у остальных и всё открытое.
 * Чужие руки сюда не попадают — это и есть данные, которые сервер отправляет игроку.
 */
export interface PlayerView {
  seat: Seat;
  dealer: Seat;
  firstPlayer: Seat;
  phase: DealPhase;
  turn: Seat | null;
  hand: Card[];
  handSizes: number[];
  bidding: BiddingState;
  contract: Contract | null;
  tricks: Trick[];
  announcements: Announcement[];
  /** Засчитанные комбинации показываются после первой взятки. */
  shownCombos: ShownCombo[] | null;
  declarationsWinnerTeam: Team | null;
  result: DealResult | null;
  legalActions: Action[];
}

function firstTrickComplete(deal: DealState): boolean {
  return deal.tricks.length > 0 && deal.tricks[0].winner !== null;
}

/** Кто уже объявил комбинацию на первой взятке — в порядке хода. */
export function announcementsOf(deal: DealState): Announcement[] {
  const strain = deal.contract?.strain;
  if (!strain || deal.tricks.length === 0) return [];
  return seatsFrom(deal.firstPlayer).flatMap((seat) => {
    if (deal.declared[seat] !== true) return [];
    const best = bestCombination(findCombinations(deal.initialHands[seat], strain), strain);
    return best ? [{ seat, kind: best.kind, points: best.points }] : [];
  });
}

/** После первой взятки показываются все комбинации команды, у которой лучшая. */
export function shownCombosOf(deal: DealState): ShownCombo[] | null {
  const declarations = deal.declarations;
  if (!declarations || !firstTrickComplete(deal)) return null;
  if (declarations.winnerTeam === null) return [];
  return seatsFrom(deal.firstPlayer)
    .filter((seat) => teamOf(seat) === declarations.winnerTeam)
    .flatMap((seat) => declarations.combos[seat].map((combo) => ({ seat, combo })));
}

export function getPlayerView(deal: DealState, seat: Seat): PlayerView {
  const shownCombos = shownCombosOf(deal);
  return structuredClone({
    seat,
    dealer: deal.dealer,
    firstPlayer: deal.firstPlayer,
    phase: deal.phase,
    turn: deal.turn,
    hand: deal.hands[seat],
    handSizes: deal.hands.map((h) => h.length),
    bidding: deal.bidding,
    contract: deal.contract,
    tricks: deal.tricks,
    announcements: announcementsOf(deal),
    shownCombos,
    declarationsWinnerTeam: shownCombos ? deal.declarations!.winnerTeam : null,
    result: deal.result,
    legalActions: legalActions(deal, seat),
  });
}
