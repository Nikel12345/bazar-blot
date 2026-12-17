import type { Contract, DealResult, Pair, PlayerView, Seat, Team } from '@blot/engine';

/*
 * Экран рисует вас внизу (место 0), а вашу команду — первой (команда 0). В сетевой игре вы
 * можете сидеть на любом месте, поэтому вид стола с сервера поворачивается: при сдвиге на shift
 * место s становится (s − shift) mod 4, а при нечётном сдвиге команды меняются местами.
 */

export function shiftSeat(seat: Seat, shift: number): Seat {
  return ((seat - shift + 8) % 4) as Seat;
}

export function shiftTeam(team: Team, shift: number): Team {
  return ((team + shift) % 2) as Team;
}

export function shiftPair(pair: Pair, shift: number): Pair {
  return shift % 2 ? [pair[1], pair[0]] : [pair[0], pair[1]];
}

/** Массив по местам (handSizes, имена): элемент места s переезжает на shiftSeat(s). */
export function shiftBySeat<T>(items: readonly T[], shift: number): T[] {
  return items.map((_, seat) => items[(seat + shift) % 4]);
}

function shiftContract(contract: Contract, shift: number): Contract {
  return { ...contract, declarer: shiftSeat(contract.declarer, shift), team: shiftTeam(contract.team, shift) };
}

function shiftResult(result: DealResult, shift: number): DealResult {
  const pair = (p: Pair) => shiftPair(p, shift);
  return {
    contract: shiftContract(result.contract, shift),
    cardPoints: pair(result.cardPoints),
    tricksWon: pair(result.tricksWon),
    comboPoints: pair(result.comboPoints),
    blotPoints: pair(result.blotPoints),
    totalPoints: pair(result.totalPoints),
    made: result.made,
    capotTeam: result.capotTeam === null ? null : shiftTeam(result.capotTeam, shift),
    multiplier: result.multiplier,
    score: pair(result.score),
    lines: shift % 2 ? [result.lines[1], result.lines[0]] : [result.lines[0], result.lines[1]],
  };
}

export function shiftView(view: PlayerView, shift: number): PlayerView {
  const seat = (s: Seat) => shiftSeat(s, shift);
  const seatOrNull = (s: Seat | null) => (s === null ? null : seat(s));
  const { bidding } = view;
  return {
    seat: seat(view.seat),
    dealer: seat(view.dealer),
    firstPlayer: seat(view.firstPlayer),
    phase: view.phase,
    turn: seatOrNull(view.turn),
    hand: view.hand,
    handSizes: shiftBySeat(view.handSizes, shift),
    bidding: {
      calls: bidding.calls.map((call) => ({ ...call, seat: seat(call.seat) })),
      high: bidding.high && { ...bidding.high, seat: seat(bidding.high.seat) },
      contra: seatOrNull(bidding.contra),
      recontra: seatOrNull(bidding.recontra),
      passesInRow: bidding.passesInRow,
      addOffer: bidding.addOffer && bidding.addOffer.map(seat),
    },
    contract: view.contract && shiftContract(view.contract, shift),
    tricks: view.tricks.map((trick) => ({
      leader: seat(trick.leader),
      cards: trick.cards.map((played) => ({ ...played, seat: seat(played.seat) })),
      winner: seatOrNull(trick.winner),
    })),
    announcements: view.announcements.map((a) => ({ ...a, seat: seat(a.seat) })),
    shownCombos: view.shownCombos && view.shownCombos.map((shown) => ({ ...shown, seat: seat(shown.seat) })),
    declarationsWinnerTeam:
      view.declarationsWinnerTeam === null ? null : shiftTeam(view.declarationsWinnerTeam, shift),
    result: view.result && shiftResult(view.result, shift),
    legalActions: view.legalActions.map((action) => ({ ...action, seat: seat(action.seat) })),
  };
}

/** Вид стола, где вы на месте 0. */
export function rotateView(view: PlayerView): PlayerView {
  return shiftView(view, view.seat);
}
