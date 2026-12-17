import {
  RANKS,
  STRAINS,
  SUITS,
  type Action,
  type BidValue,
  type Card,
  type Pair,
  type PlayerView,
  type Seat,
  type Strain,
  type Team,
} from '@blot/engine';

/**
 * Сообщения между клиентом и сервером сетевой игры. Ходят по WebSocket в виде JSON.
 * Партию ведёт сервер: клиент присылает намерения, сервер проверяет их движком и рассылает
 * каждому игроку то, что видно с его места.
 */

export const NAME_MAX = 20;

/** Время на ход живого игрока; вышло — за него ходит бот. */
export const TURN_TIME = 30_000;

/** team — четверо людей, двое на двое; duel — двое людей друг против друга, партнёры у обоих — боты. */
export type TableMode = 'team' | 'duel';

type WithoutSeat<T> = T extends unknown ? Omit<T, 'seat'> : never;

/** Действие игрока. Место за столом сервер подставляет сам — от клиента его не берут. */
export type Move = WithoutSeat<Action>;

export type ClientMessage =
  /**
   * Первое сообщение после подключения. Токен — от прошлого раза: с ним игрок вернётся на своё место.
   * clone — номера включённых пунктов настройки клона: по ним играет бот в паре с игроком.
   */
  | { t: 'hello'; name: string; token?: string; clone?: number[] }
  /** Сесть за первый стол этого режима, где собираются игроки, а если такого нет — создать новый. */
  | { t: 'find'; mode: TableMode }
  /** Стол только для своих: в поиск не попадает, войти можно по коду. */
  | { t: 'create'; mode: TableMode }
  | { t: 'join'; code: string }
  /** Пересесть на свободное место, пока партия не идёт. */
  | { t: 'sit'; seat: Seat }
  /** Начать, не дожидаясь, пока соберутся все (только создатель стола); пустые места займут боты. */
  | { t: 'start' }
  | { t: 'move'; move: Move }
  | { t: 'leave' };

export type ErrorCode =
  | 'bad-message'
  | 'not-found'
  | 'full'
  | 'started'
  | 'seat-taken'
  | 'not-host'
  | 'not-at-table'
  | 'illegal-move'
  | 'internal';

export type ServerMessage =
  /** Токен клиент хранит у себя и присылает при следующем подключении. */
  | { t: 'welcome'; token: string; name: string }
  /** Состояние стола после каждого изменения; null — игрок не за столом. */
  | { t: 'table'; table: TableState | null }
  | { t: 'error'; code: ErrorCode };

/** lobby — собираются игроки, playing — идёт партия, finished — партия сыграна, можно начать новую. */
export type TableStatus = 'lobby' | 'playing' | 'finished';

export type SeatInfo = { kind: 'bot' } | { kind: 'human'; name: string; online: boolean };

export interface TableState {
  code: string;
  mode: TableMode;
  status: TableStatus;
  /** Ваше место. */
  seat: Seat;
  /** Место создателя стола: он начинает партию. */
  host: Seat;
  /** null — место свободно. */
  seats: (SeatInfo | null)[];
  game: GameState | null;
}

export interface GameState {
  view: PlayerView;
  scores: Pair;
  target: number;
  dealNumber: number;
  winner: Team | null;
  /** Сколько миллисекунд осталось у живого игрока, чей сейчас ход; null — таймер не идёт. */
  turnTimeLeft: number | null;
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isMode(value: unknown): value is TableMode {
  return value === 'team' || value === 'duel';
}

function parseCard(value: unknown): Card | null {
  if (typeof value !== 'object' || value === null) return null;
  const { suit, rank } = value as Record<string, unknown>;
  if (!SUITS.includes(suit as Card['suit']) || !RANKS.includes(rank as Card['rank'])) return null;
  return { suit: suit as Card['suit'], rank: rank as Card['rank'] };
}

/** Ход из сообщения клиента — новый объект только с известными полями, чтобы лишнее не попало в партию. */
function parseMove(value: unknown): Move | null {
  if (typeof value !== 'object' || value === null) return null;
  const move = value as Record<string, unknown>;
  switch (move.type) {
    case 'pass':
    case 'contra':
    case 'recontra':
      return { type: move.type };
    case 'bid': {
      const { value: bid, strain } = move;
      if (!(Number.isInteger(bid) || bid === 'capot') || !STRAINS.includes(strain as Strain)) return null;
      return { type: 'bid', value: bid as BidValue, strain: strain as Strain };
    }
    case 'play': {
      const card = parseCard(move.card);
      return card && { type: 'play', card };
    }
    case 'declare':
      return typeof move.declare === 'boolean' ? { type: 'declare', declare: move.declare } : null;
    default:
      return null;
  }
}

/** Разбирает и проверяет сообщение клиента; null — сообщение не по протоколу. */
export function parseClientMessage(text: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Record<string, unknown>;
  switch (message.t) {
    case 'hello': {
      const name = typeof message.name === 'string' ? message.name.trim() : '';
      const { token, clone } = message;
      if (!name || name.length > NAME_MAX || (token !== undefined && typeof token !== 'string')) return null;
      if (clone !== undefined && !(Array.isArray(clone) && clone.length <= 100 && clone.every(Number.isInteger))) {
        return null;
      }
      return {
        t: 'hello',
        name,
        ...(token !== undefined && { token }),
        ...(clone !== undefined && { clone: [...(clone as number[])] }),
      };
    }
    case 'find':
      return isMode(message.mode) ? { t: 'find', mode: message.mode } : null;
    case 'create':
      return isMode(message.mode) ? { t: 'create', mode: message.mode } : null;
    case 'start':
    case 'leave':
      return { t: message.t };
    case 'join':
      return typeof message.code === 'string' ? { t: 'join', code: message.code.trim().toUpperCase() } : null;
    case 'sit':
      return isSeat(message.seat) ? { t: 'sit', seat: message.seat } : null;
    case 'move': {
      const move = parseMove(message.move);
      return move && { t: 'move', move };
    }
    default:
      return null;
  }
}
