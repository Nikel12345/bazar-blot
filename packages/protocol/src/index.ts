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

/** Фишки — только виртуальные. Новый профиль получает START_CHIPS, каждый день — DAILY_BONUS. */
export const START_CHIPS = 1000;
export const DAILY_BONUS = 100;
/**
 * Ставка каждого человека за сетевой партией (игр без ставки нет). Боты не ставят.
 * Ставки людей делят люди из выигравшей команды; ушедший посреди партии свою ставку теряет.
 */
export const STAKE = 50;

/** team — четверо людей, двое на двое; duel — двое людей друг против друга, партнёры у обоих — боты. */
export type TableMode = 'team' | 'duel';

/** Сервисы, через которые можно войти в профиль. */
export type LoginProvider = 'google' | 'telegram';
export const LOGIN_PROVIDERS: readonly LoginProvider[] = ['google', 'telegram'];

/**
 * Номер игры в Google (Google Cloud Console → Google Auth Platform → Clients, тип Web application).
 * Не секрет: кнопка входа на странице передаёт его Google, сервер сверяет с ним подтверждение входа.
 */
export const GOOGLE_CLIENT_ID = '85431949620-l1fu07sek3omm3j0qt25dkv69koj166a.apps.googleusercontent.com';

/** Коды, с которыми сервер закрывает соединение. */
export const CLOSE_REPLACED = 4000;
export const CLOSE_LOGGED_OUT = 4001;

/**
 * Тестовый вход — на разработке, пока нет настоящих сервисов: вместо окна Google или Telegram
 * игра предлагает выбрать один из этих аккаунтов, credential — `test:<id>`.
 */
export const TEST_ACCOUNTS = [
  { id: '1', name: 'Аня', email: 'anya@example.com', username: 'anya_blot' },
  { id: '2', name: 'Борис', email: 'boris@example.com', username: 'boris_blot' },
  { id: '3', name: 'Вика', email: 'vika@example.com', username: 'vika_blot' },
  { id: '4', name: 'Гена', email: 'gena@example.com', username: 'gena_blot' },
] as const;

export interface AccountInfo {
  name: string;
  /** Через какие сервисы можно войти в профиль. */
  logins: LoginProvider[];
  /** Фишки. */
  balance: number;
}

type WithoutSeat<T> = T extends unknown ? Omit<T, 'seat'> : never;

/** Действие игрока. Место за столом сервер подставляет сам — от клиента его не берут. */
export type Move = WithoutSeat<Action>;

export type ClientMessage =
  /**
   * Первое сообщение после подключения. Токен выдан при входе: с ним игрок попадает в свой профиль
   * и возвращается на своё место за столом. Без токена или с недействительным — ответ signed-out.
   * clone — номера включённых пунктов настройки клона: по ним играет бот в паре с игроком.
   * profileOnly — соединение только для профиля (главное меню, экран профиля, вход): игрок не садится
   * обратно за свой стол и не вытесняет соединение на другом устройстве.
   */
  | { t: 'hello'; token?: string; clone?: number[]; profileOnly?: boolean }
  /** Сесть за первый стол этого режима, где собираются игроки, а если такого нет — создать новый. */
  | { t: 'find'; mode: TableMode }
  /** Стол только для своих: в поиск не попадает, войти можно по коду. */
  | { t: 'create'; mode: TableMode }
  | { t: 'join'; code: string }
  /** Пересесть на свободное место, пока партия не идёт. */
  | { t: 'sit'; seat: Seat }
  /** Начать, не дожидаясь, пока соберутся все (только создатель стола); пустые места займут боты. */
  | { t: 'start' }
  /** Игрок поменял настройку клона: бот в паре с ним и бот вместо него дальше играют по новой. */
  | { t: 'clone'; clone: number[] }
  | { t: 'move'; move: Move }
  | { t: 'leave' }
  /**
   * Вход через сервис (credential — то, что выдал сервис): в профиль, к которому привязан этот вход,
   * а если вход новый — в новый профиль. Уже войдя, так привязывают к профилю ещё один сервис.
   */
  | { t: 'login'; provider: LoginProvider; credential: string }
  /** Выйти из профиля на этом устройстве: сервер закрывает соединение (CLOSE_LOGGED_OUT), токен больше не действует. */
  | { t: 'logout' }
  | { t: 'rename'; name: string };

export type ErrorCode =
  | 'bad-message'
  | 'not-found'
  | 'full'
  | 'started'
  | 'seat-taken'
  | 'not-host'
  | 'not-at-table'
  | 'illegal-move'
  /** Сервис не подтвердил вход. */
  | 'login-failed'
  /** Этот вход уже привязан к другому профилю. */
  | 'login-taken'
  /** Фишек меньше ставки — за стол не сесть. */
  | 'no-chips'
  | 'internal';

export type ServerMessage =
  /**
   * Вход выполнен. Токен клиент хранит у себя и присылает при следующем подключении.
   * testLogin — сервер принимает тестовый вход вместо настоящих сервисов (только на разработке).
   * bonus — только что начислен ежедневный бонус (он уже в балансе).
   */
  | { t: 'welcome'; token: string; account: AccountInfo; testLogin: boolean; bonus?: number }
  /** Вход не выполнен (нет токена или он недействителен): дальше — login. */
  | { t: 'signed-out'; testLogin: boolean }
  /** Профиль изменился: привязка сервиса, новое имя, ставка, выигрыш. */
  | { t: 'account'; account: AccountInfo }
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
  /** Ставка каждого человека за этим столом. */
  stake: number;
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
  /** Сколько фишек вы выиграли (+) или потеряли (−) за партию; null — партия не окончена. */
  chips: number | null;
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/** Подтверждение входа от сервиса (у Google — подписанный токен) заведомо короче. */
const CREDENTIAL_MAX = 3000;

/** Имя без пробелов по краям; null — пустое или длиннее NAME_MAX. */
function parseName(value: unknown): string | null {
  const name = typeof value === 'string' ? value.trim() : '';
  return name !== '' && name.length <= NAME_MAX ? name : null;
}

/** Номера включённых пунктов настройки клона; null — не список чисел. */
function parseClone(value: unknown): number[] | null {
  return Array.isArray(value) && value.length <= 100 && value.every(Number.isInteger) ? [...(value as number[])] : null;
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
      const { token, profileOnly } = message;
      if (token !== undefined && typeof token !== 'string') return null;
      if (profileOnly !== undefined && typeof profileOnly !== 'boolean') return null;
      const clone = message.clone === undefined ? undefined : parseClone(message.clone);
      if (clone === null) return null;
      return {
        t: 'hello',
        ...(token !== undefined && { token }),
        ...(clone !== undefined && { clone }),
        ...(profileOnly && { profileOnly }),
      };
    }
    case 'clone': {
      const clone = parseClone(message.clone);
      return clone && { t: 'clone', clone };
    }
    case 'find':
      return isMode(message.mode) ? { t: 'find', mode: message.mode } : null;
    case 'create':
      return isMode(message.mode) ? { t: 'create', mode: message.mode } : null;
    case 'start':
    case 'leave':
    case 'logout':
      return { t: message.t };
    case 'login': {
      const { provider, credential } = message;
      if (!LOGIN_PROVIDERS.includes(provider as LoginProvider)) return null;
      if (typeof credential !== 'string' || !credential || credential.length > CREDENTIAL_MAX) return null;
      return { t: 'login', provider: provider as LoginProvider, credential };
    }
    case 'rename': {
      const name = parseName(message.name);
      return name === null ? null : { t: 'rename', name };
    }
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
