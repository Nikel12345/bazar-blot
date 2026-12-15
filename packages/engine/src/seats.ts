/**
 * Места за столом по часовой стрелке: 0, 1, 2, 3.
 * Партнёры сидят напротив: команда 0 — места 0 и 2, команда 1 — места 1 и 3.
 */
export type Seat = 0 | 1 | 2 | 3;
export type Team = 0 | 1;

export const SEATS: readonly Seat[] = [0, 1, 2, 3];

export function teamOf(seat: Seat): Team {
  return (seat % 2) as Team;
}

export function nextSeat(seat: Seat): Seat {
  return ((seat + 1) % 4) as Seat;
}

export function partnerOf(seat: Seat): Seat {
  return ((seat + 2) % 4) as Seat;
}

export function otherTeam(team: Team): Team {
  return (1 - team) as Team;
}

/** Места по порядку хода, начиная с `first`. */
export function seatsFrom(first: Seat): Seat[] {
  return [0, 1, 2, 3].map((i) => ((first + i) % 4) as Seat);
}
