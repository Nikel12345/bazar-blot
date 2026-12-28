import { randomInt, randomUUID } from 'node:crypto';
import {
  IllegalActionError,
  SEATS,
  applyMatchAction,
  createDeck,
  createMatch,
  getPlayerView,
  mustDecideDeclaration,
  partnerOf,
  shuffle,
  startNextDeal,
  teamOf,
  type Action,
  type MatchState,
  type Seat,
  type Team,
} from '@blot/engine';
import { OPPONENT_RULES, chooseAction, type CloneRules } from '@blot/bots';
import {
  STAKE,
  TURN_TIME,
  type Move,
  type SeatInfo,
  type TableMode,
  type TableState,
  type TableStatus,
} from '@blot/protocol';
import type { Player } from './accounts';
import type { Bank } from './bank';
import { PlayerError } from './errors';

/** Паузы в миллисекундах. Ходы ботов — как в игре на устройстве (DELAY в useLocalGame). */
export interface Timing {
  bid: number;
  play: number;
  declare: number;
  /** Закрытая взятка лежит на столе и уезжает к взявшему — следующий ход после этого. */
  trick: number;
  redeal: number;
  /** Итоги раунда на экране до следующей раздачи. */
  result: number;
  /** Время на ход живого игрока; вышло — за него ходит бот. */
  turn: number;
  /** Связь пропала: столько ждём, что игрок вернётся (например, после перезапуска сервера), прежде чем за него сходит бот. */
  grace: number;
  /** Стол, где никого нет в сети, закрывается через это время. */
  idle: number;
}

export const TIMING: Timing = {
  bid: 750,
  play: 650,
  declare: 350,
  trick: 1250,
  redeal: 1300,
  result: 4500,
  turn: TURN_TIME,
  grace: 5000,
  idle: 10 * 60_000,
};

export interface TableEvents {
  change(table: Table): void;
  close(table: Table): void;
}

type Occupant = { kind: 'bot' } | { kind: 'human'; player: Player; online: boolean; offlineSince: number };

/** Стол в снимке (при перезапуске сервера): вместо игроков — их id, игроки сохраняются отдельно. */
export interface TableSnapshot {
  code: string;
  mode: TableMode;
  listed: boolean;
  status: TableStatus;
  hostId: string | null;
  seats: ({ kind: 'bot' } | { kind: 'human'; playerId: string } | null)[];
  match: MatchState | null;
  moves: number;
  /** Сколько оставалось времени на ход, если шёл таймер. */
  turnLeft: number | null;
  /** Партия (для журнала фишек) и кто за неё поставил. */
  matchId: string | null;
  paid: string[];
}

/**
 * Места для людей в порядке рассадки. Вдвоём на двое второй садится в пару к первому,
 * следующие — соперниками. Один на один люди сидят друг против друга, на местах партнёров — боты.
 */
const HUMAN_SEATS: Record<TableMode, Seat[]> = { team: [0, 2, 1, 3], duel: [0, 1] };

/** Наибольший диапазон, который принимает crypto.randomInt. */
const RANDOM_RANGE = 2 ** 48 - 1;

function newDeck() {
  return shuffle(createDeck(), () => randomInt(RANDOM_RANGE) / RANDOM_RANGE);
}

function seatInfo(occupant: Occupant | null): SeatInfo | null {
  if (occupant === null || occupant.kind === 'bot') return occupant;
  return { kind: 'human', name: occupant.player.name, online: occupant.online };
}

function closesTrick(prev: MatchState, next: MatchState): boolean {
  if (prev.deal.phase !== 'playing') return false;
  return next.deal.tricks[prev.deal.tricks.length - 1]?.winner != null;
}

/**
 * Стол на четверых. Ведёт партию: проверяет ходы движком, ходит ботами за пустые места
 * и за тех, кто отключился или не успел, и после каждого изменения сообщает об этом (events.change).
 */
export class Table {
  status: TableStatus = 'lobby';
  private readonly seats: (Occupant | null)[] = [null, null, null, null];
  /** Первый севший за стол; он может начать партию, не дожидаясь остальных. */
  private hostId: string | null = null;
  private match: MatchState | null = null;
  /** Сколько действий сделано с начала партии: по нему видно, что ход сменился. */
  private moves = 0;
  private deadline: { moves: number; at: number } | null = null;
  private pauseUntil = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private matchId: string | null = null;
  /** Кто поставил на эту партию; ушедший остаётся здесь, но выигрыша не получит. */
  private paid = new Set<string>();
  /** Чем закончилась партия для поставивших: сколько фишек вернулось. */
  private readonly payouts = new Map<string, number>();

  /** listed — стол виден в поиске; стол, созданный по коду, туда не попадает. */
  constructor(
    readonly code: string,
    readonly mode: TableMode,
    readonly listed: boolean,
    private readonly timing: Timing,
    private readonly events: TableEvents,
    private readonly bank: Bank,
  ) {
    for (const seat of SEATS) if (!HUMAN_SEATS[mode].includes(seat)) this.seats[seat] = { kind: 'bot' };
  }

  /** Стол из снимка. Все люди пока не в сети: партия ждёт, пока они переподключатся. */
  static restore(
    saved: TableSnapshot,
    players: ReadonlyMap<string, Player>,
    timing: Timing,
    events: TableEvents,
    bank: Bank,
  ): Table {
    const table = new Table(saved.code, saved.mode, saved.listed, timing, events, bank);
    const now = Date.now();
    saved.seats.forEach((seat, i) => {
      if (seat?.kind !== 'human') {
        table.seats[i] = seat;
        return;
      }
      const player = players.get(seat.playerId);
      if (!player) throw new Error(`в снимке нет игрока ${seat.playerId}`);
      table.seats[i] = { kind: 'human', player, online: false, offlineSince: now };
    });
    table.status = saved.status;
    table.hostId = saved.hostId;
    table.match = saved.match;
    table.moves = saved.moves;
    table.matchId = saved.matchId;
    table.paid = new Set(saved.paid);
    if (saved.turnLeft !== null) table.deadline = { moves: saved.moves, at: now + saved.turnLeft };
    // Снимок от несовместимой версии движок не прочитает — такой стол не восстанавливаем.
    if (table.match) for (const seat of SEATS) getPlayerView(table.match.deal, seat);
    table.schedule();
    return table;
  }

  snapshot(): TableSnapshot {
    return {
      code: this.code,
      mode: this.mode,
      listed: this.listed,
      status: this.status,
      hostId: this.hostId,
      seats: this.seats.map((o) => (o?.kind === 'human' ? { kind: 'human', playerId: o.player.id } : o)),
      match: this.match,
      moves: this.moves,
      turnLeft: this.deadline?.moves === this.moves ? Math.max(0, this.deadline.at - Date.now()) : null,
      matchId: this.matchId,
      paid: [...this.paid],
    };
  }

  players(): Player[] {
    return this.seats.flatMap((o) => (o?.kind === 'human' ? [o.player] : []));
  }

  seatOf(playerId: string): Seat | null {
    const seat = this.seats.findIndex((o) => o?.kind === 'human' && o.player.id === playerId);
    return seat === -1 ? null : (seat as Seat);
  }

  hasFreeSeat(): boolean {
    return HUMAN_SEATS[this.mode].some((seat) => this.isFree(seat));
  }

  /** Сесть на первое свободное место. Когда все места для людей заняты, партия начинается сама. */
  join(player: Player): void {
    if (this.seatOf(player.id) !== null) return;
    if (this.status === 'playing') throw new PlayerError('started');
    const seat = HUMAN_SEATS[this.mode].find((s) => this.isFree(s));
    if (seat === undefined) throw new PlayerError('full');
    this.seats[seat] = { kind: 'human', player, online: true, offlineSince: 0 };
    this.hostId ??= player.id;
    if (this.status === 'lobby' && !this.hasFreeSeat()) this.begin();
    else this.changed();
  }

  sit(playerId: string, seat: Seat): void {
    const from = this.mustSeat(playerId);
    if (this.status === 'playing') throw new PlayerError('started');
    if (from === seat) return;
    if (!this.isFree(seat)) throw new PlayerError('seat-taken');
    this.seats[seat] = this.seats[from];
    this.seats[from] = null;
    this.changed();
  }

  leave(playerId: string): void {
    const seat = this.seatOf(playerId);
    if (seat === null) return;
    // Посреди партии за ушедшего доигрывает бот.
    this.seats[seat] = this.status === 'playing' ? { kind: 'bot' } : null;
    const humans = this.players();
    if (humans.length === 0) return this.close();
    if (this.hostId === playerId) this.hostId = humans[0].id;
    this.changed();
  }

  setOnline(playerId: string, online: boolean): void {
    const occupant = this.seats[this.mustSeat(playerId)];
    if (occupant?.kind !== 'human') return;
    occupant.online = online;
    if (!online) occupant.offlineSince = Date.now();
    this.changed();
  }

  /** Начать, не дожидаясь остальных: пустые места займут боты. */
  start(playerId: string): void {
    this.mustSeat(playerId);
    if (playerId !== this.hostId) throw new PlayerError('not-host');
    if (this.status === 'playing') throw new PlayerError('started');
    this.begin();
  }

  /** Партия начинается: каждый человек ставит STAKE (не хватает хоть у одного — не начинается). */
  private begin(): void {
    const humans = this.players();
    const matchId = randomUUID();
    this.bank.charge(humans, STAKE, matchId);
    this.matchId = matchId;
    this.paid = new Set(humans.map((player) => player.id));
    this.payouts.clear();
    for (const seat of SEATS) this.seats[seat] ??= { kind: 'bot' };
    this.match = createMatch(newDeck(), { firstDealer: randomInt(4) as Seat });
    this.status = 'playing';
    this.moves = 0;
    this.pauseUntil = 0;
    this.deadline = null;
    this.changed();
  }

  move(playerId: string, move: Move): void {
    const seat = this.mustSeat(playerId);
    if (this.status !== 'playing') throw new PlayerError('illegal-move');
    this.apply({ ...move, seat });
  }

  stateFor(playerId: string): TableState {
    const seat = this.mustSeat(playerId);
    const match = this.match;
    return {
      code: this.code,
      mode: this.mode,
      status: this.status,
      seat,
      host: this.seatOf(this.hostId!)!,
      stake: STAKE,
      seats: this.seats.map(seatInfo),
      game: match && {
        view: getPlayerView(match.deal, seat),
        scores: match.scores,
        target: match.target,
        dealNumber: match.dealNumber,
        winner: match.winner,
        turnTimeLeft: this.turnTimeLeft(),
        chips: this.payouts.has(playerId) ? this.payouts.get(playerId)! - STAKE : null,
      },
    };
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.stop();
    this.events.close(this);
  }

  /** Остановить таймеры, ничего не сообщая игрокам: сервер выключается, стол уже в снимке. */
  stop(): void {
    clearTimeout(this.timer);
    clearTimeout(this.idleTimer);
  }

  /** Место для человека свободно, если на нём никого; между партиями — и если там бот. */
  private isFree(seat: Seat): boolean {
    if (!HUMAN_SEATS[this.mode].includes(seat)) return false;
    const occupant = this.seats[seat];
    return occupant === null || (occupant.kind === 'bot' && this.status !== 'playing');
  }

  private mustSeat(playerId: string): Seat {
    const seat = this.seatOf(playerId);
    if (seat === null) throw new PlayerError('not-at-table');
    return seat;
  }

  private apply(action: Action): void {
    const prev = this.match!;
    let next: MatchState;
    try {
      next = applyMatchAction(prev, action);
    } catch (error) {
      if (error instanceof IllegalActionError) throw new PlayerError('illegal-move');
      throw error;
    }
    this.match = next;
    this.moves++;
    if (closesTrick(prev, next)) this.pauseUntil = Date.now() + this.timing.trick;
    if (next.winner !== null) {
      this.status = 'finished';
      this.settle(next.winner);
    }
    this.changed();
  }

  /**
   * Ставки людей делят люди выигравшей команды, которые поставили и досидели до конца.
   * Бот ставку не делал и выигрыша не получает; если среди победителей людей нет, ставки сгорают.
   */
  private settle(winner: Team): void {
    const winners = this.seats.flatMap((o, seat) =>
      o?.kind === 'human' && teamOf(seat as Seat) === winner && this.paid.has(o.player.id) ? [o.player] : [],
    );
    const share = winners.length > 0 ? Math.floor((this.paid.size * STAKE) / winners.length) : 0;
    for (const id of this.paid) this.payouts.set(id, 0);
    for (const player of winners) {
      this.bank.credit(player, share, this.matchId!);
      this.payouts.set(player.id, share);
    }
    this.paid.clear();
  }

  private nextDeal(): void {
    this.match = startNextDeal(this.match!, newDeck());
    this.moves++;
    this.pauseUntil = 0;
    this.changed();
  }

  private autoMove(seat: Seat): void {
    const action = chooseAction(getPlayerView(this.match!.deal, seat), this.rulesFor(seat));
    if (action) this.apply(action);
  }

  /**
   * Бот за человека играет по его настройке клона, бот в паре с человеком — по настройке
   * партнёра (как клон в игре с ботами), остальные — по старым пунктам, как соперники.
   */
  private rulesFor(seat: Seat): CloneRules {
    const own = this.seats[seat];
    if (own?.kind === 'human') return own.player.clone;
    const partner = this.seats[partnerOf(seat)];
    return partner?.kind === 'human' ? partner.player.clone : OPPONENT_RULES;
  }

  private changed(): void {
    this.schedule();
    this.events.change(this);
  }

  /** Что и когда произойдёт само: ход бота, ход за не успевшего, следующая раздача. */
  private schedule(): void {
    clearTimeout(this.timer);
    // Если в сети никого, партия ждёт, а стол со временем закрывается.
    if (!this.seats.some((o) => o?.kind === 'human' && o.online)) {
      this.idleTimer ??= setTimeout(() => this.close(), this.timing.idle);
      return;
    }
    clearTimeout(this.idleTimer);
    this.idleTimer = undefined;

    const match = this.match;
    if (this.status !== 'playing' || !match) return;
    const pause = Math.max(0, this.pauseUntil - Date.now());
    const { phase, turn } = match.deal;
    if (phase === 'redeal') return this.after(this.timing.redeal, () => this.nextDeal());
    if (phase === 'finished') return this.after(pause + this.timing.result, () => this.nextDeal());

    const seat = turn!;
    const occupant = this.seats[seat]!;
    if (occupant.kind === 'human' && occupant.online) {
      if (this.deadline?.moves !== this.moves) {
        this.deadline = { moves: this.moves, at: Date.now() + pause + this.timing.turn };
      }
      return this.after(this.deadline.at - Date.now(), () => this.autoMove(seat));
    }
    const think =
      phase === 'bidding'
        ? this.timing.bid
        : mustDecideDeclaration(match.deal, seat)
          ? this.timing.declare
          : this.timing.play;
    const grace = occupant.kind === 'human' ? occupant.offlineSince + this.timing.grace - Date.now() : 0;
    this.after(Math.max(pause + think, grace), () => this.autoMove(seat));
  }

  private after(ms: number, run: () => void): void {
    this.timer = setTimeout(() => {
      // Ошибка в одном столе не должна ронять сервер со всеми остальными.
      try {
        run();
      } catch (error) {
        console.error(`Стол ${this.code}:`, error);
      }
    }, Math.max(0, ms));
  }

  private turnTimeLeft(): number | null {
    const deal = this.match?.deal;
    if (this.status !== 'playing' || !deal || deal.turn === null || this.deadline?.moves !== this.moves) return null;
    const occupant = this.seats[deal.turn];
    if (occupant?.kind !== 'human' || !occupant.online) return null;
    return Math.max(0, this.deadline.at - Date.now());
  }
}
