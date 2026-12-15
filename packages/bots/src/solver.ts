import {
  LAST_TRICK_POINTS,
  SUITS,
  cardPoints,
  cardPower,
  teamOf,
  type Card,
  type PlayedCard,
  type Seat,
  type Strain,
  type Team,
} from '@blot/engine';

/**
 * Точный розыгрыш с открытыми картами: сколько очков возьмёт команда `team` до конца раздачи,
 * если все играют наилучшим образом. Перебор с альфа-бета отсечением и запоминанием позиций
 * на границах взяток. Карта — бит в 32-битной маске: масть × 8 + сила карты в этой игре.
 */
export function solveOpen(
  hands: readonly (readonly Card[])[],
  trick: readonly PlayedCard[],
  turn: Seat,
  strain: Strain,
  team: Team,
): number {
  const search = new Search(hands, trick, strain, team);
  return search.play(turn, 0, -Infinity, Infinity);
}

/** Очки команды за остаток раздачи для каждого из ходов игрока `turn`. */
export function solveMoves(
  hands: readonly (readonly Card[])[],
  trick: readonly PlayedCard[],
  turn: Seat,
  strain: Strain,
  team: Team,
  moves: readonly Card[],
): number[] {
  const search = new Search(hands, trick, strain, team);
  return moves.map((card) => search.after(turn, search.index(card)));
}

const EXACT = 0;
const LOWER = 1;
const UPPER = 2;

class Search {
  private readonly hands: number[];
  private readonly points: number[] = new Array<number>(32).fill(0);
  private readonly trump: number;
  private readonly seatAt: number[] = [];
  private readonly cardAt: number[] = [];
  private len = 0;
  private readonly table = new Map<string, number>();

  constructor(
    hands: readonly (readonly Card[])[],
    trick: readonly PlayedCard[],
    private readonly strain: Strain,
    private readonly team: Team,
  ) {
    for (const suit of SUITS) {
      for (const rank of ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const) {
        const card: Card = { suit, rank };
        this.points[this.index(card)] = cardPoints(card, strain);
      }
    }
    this.trump = strain === 'NT' ? -1 : SUITS.indexOf(strain);
    this.hands = hands.map((h) => h.reduce((mask, c) => mask | (1 << this.index(c)), 0));
    for (const p of trick) {
      this.seatAt[this.len] = p.seat;
      this.cardAt[this.len] = this.index(p.card);
      this.len++;
    }
  }

  index(card: Card): number {
    return SUITS.indexOf(card.suit) * 8 + cardPower(card, this.strain);
  }

  /** Значение позиции после хода `seat` картой `card`. */
  after(seat: Seat, card: number): number {
    return this.withMove(seat, card, 0, -Infinity, Infinity);
  }

  /** Лучший итог для команды из позиции, где ходит `turn`, а текущая взятка началась с индекса `start`. */
  play(turn: number, start: number, alpha: number, beta: number): number {
    const inTrick = this.len - start;
    let key = '';
    let hint = -1;
    if (inTrick === 0) {
      key = `${turn}.${this.hands[0]}.${this.hands[1]}.${this.hands[2]}.${this.hands[3]}`;
      const hit = this.table.get(key);
      if (hit !== undefined) {
        // Запись: значение << 7 | лучший ход << 2 | вид оценки.
        const value = hit >> 7;
        const kind = hit & 3;
        if (kind === EXACT || (kind === LOWER && value >= beta) || (kind === UPPER && value <= alpha)) return value;
        hint = (hit >> 2) & 31;
      }
    }
    const maximize = teamOf(turn as Seat) === this.team;
    const a0 = alpha;
    const b0 = beta;
    let best = maximize ? -Infinity : Infinity;
    let bestMove = 0;
    const moves = this.moves(turn, start);
    // Ход, оказавшийся лучшим в прошлый раз, пробуем первым — так отсечения срабатывают раньше.
    if (hint >= 0) {
      const i = moves.indexOf(hint);
      if (i > 0) moves.unshift(moves.splice(i, 1)[0]);
    }
    for (const card of moves) {
      const value = this.withMove(turn, card, start, alpha, beta);
      if (maximize ? value > best : value < best) {
        best = value;
        bestMove = card;
      }
      if (maximize && best > alpha) alpha = best;
      if (!maximize && best < beta) beta = best;
      if (alpha >= beta) break;
    }
    if (inTrick === 0) {
      const kind = best <= a0 ? UPPER : best >= b0 ? LOWER : EXACT;
      this.table.set(key, (best << 7) | (bestMove << 2) | kind);
    }
    return best;
  }

  private withMove(turn: number, card: number, start: number, alpha: number, beta: number): number {
    const bit = 1 << card;
    this.hands[turn] &= ~bit;
    this.seatAt[this.len] = turn;
    this.cardAt[this.len] = card;
    this.len++;
    let value: number;
    if (this.len - start === 4) {
      const winner = this.winner(start);
      const last = (this.hands[0] | this.hands[1] | this.hands[2] | this.hands[3]) === 0;
      let gain = 0;
      if (teamOf(winner as Seat) === this.team) {
        for (let i = start; i < start + 4; i++) gain += this.points[this.cardAt[i]];
        if (last) gain += LAST_TRICK_POINTS;
      }
      value = last ? gain : gain + this.play(winner, this.len, alpha - gain, beta - gain);
    } else {
      value = this.play((turn + 1) % 4, start, alpha, beta);
    }
    this.len--;
    this.hands[turn] |= bit;
    return value;
  }

  private winner(start: number): number {
    let best = this.cardAt[start];
    let seat = this.seatAt[start];
    for (let i = start + 1; i < this.len; i++) {
      const card = this.cardAt[i];
      const suit = card >> 3;
      const bestSuit = best >> 3;
      if ((suit === this.trump && bestSuit !== this.trump) || (suit === bestSuit && card > best)) {
        best = card;
        seat = this.seatAt[i];
      }
    }
    return seat;
  }

  /** Разрешённые ходы по правилам (как legalCards в движке), от сильных к слабым, без равноценных. */
  private moves(turn: number, start: number): number[] {
    const hand = this.hands[turn];
    let legal = hand;
    if (this.len > start) {
      const led = this.cardAt[start] >> 3;
      const follow = hand & (0xff << (led * 8));
      let topTrump = -1;
      for (let i = start; i < this.len; i++) {
        if (this.cardAt[i] >> 3 === this.trump) topTrump = Math.max(topTrump, this.cardAt[i] & 7);
      }
      const overTrump = (trumps: number) => {
        const higher = trumps & ~((1 << (this.trump * 8 + topTrump + 1)) - 1);
        return higher !== 0 ? higher : trumps;
      };
      if (led === this.trump) legal = follow !== 0 ? overTrump(follow) : hand;
      else if (follow !== 0) legal = follow;
      else if (this.trump >= 0 && teamOf(this.winner(start) as Seat) !== teamOf(turn as Seat)) {
        const trumps = hand & (0xff << (this.trump * 8));
        legal = trumps !== 0 ? overTrump(trumps) : hand;
      }
    }
    // Чужие карты на руках и во взятке: если такая лежит между двумя моими, эти две не равноценны.
    let rest = 0;
    for (let s = 0; s < 4; s++) if (s !== turn) rest |= this.hands[s];
    for (let i = start; i < this.len; i++) rest |= 1 << this.cardAt[i];
    const result: number[] = [];
    const suits = this.trump >= 0 ? [this.trump, ...[0, 1, 2, 3].filter((s) => s !== this.trump)] : [0, 1, 2, 3];
    for (const suit of suits) {
      let prev = -1;
      for (let card = suit * 8 + 7; card >= suit * 8; card--) {
        if (!(legal & (1 << card))) {
          if (rest & (1 << card)) prev = -1;
          continue;
        }
        // Соседняя по силе карта того же достоинства в очках ничего не меняет — её не перебираем.
        if (prev >= 0 && this.points[prev] === this.points[card]) continue;
        result.push(card);
        prev = card;
      }
    }
    return result;
  }
}
