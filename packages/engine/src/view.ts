import type { Card } from './cards';
import type { BiddingState, Action, DealPhase, DealState } from './deal';
import { legalActions } from './deal';
import type { Contract } from './bidding';
import type { ComboKind, Combination } from './combinations';
import type { Trick } from './play';
import type { DealResult } from './scoring';
import { seatsFrom, teamOf, type Seat, type Team } from './seats';

/** Объявление на первой взятке: тип лучшей комбинации игрока (null — комбинаций нет). */
export interface Announcement {
  seat: Seat;
  kind: ComboKind | null;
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

/** Игрок объявляет комбинацию на первой взятке, когда делает свой ход. */
export function announcementsOf(deal: DealState): Announcement[] {
  const declarations = deal.declarations;
  if (!declarations || deal.tricks.length === 0) return [];
  return deal.tricks[0].cards.map(({ seat }) => {
    const best = declarations.best[seat];
    return { seat, kind: best?.kind ?? null, points: best?.points ?? 0 };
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
