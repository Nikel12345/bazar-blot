import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { JWTVerifyGetKey } from 'jose';
import { WebSocket, WebSocketServer } from 'ws';
import { DEFAULT_RULES, rulesFrom, type CloneRules } from '@blot/bots';
import {
  CLOSE_LOGGED_OUT,
  CLOSE_REPLACED,
  STAKE,
  parseClientMessage,
  type AccountInfo,
  type ClientMessage,
  type ServerMessage,
  type TableMode,
} from '@blot/protocol';
import { Accounts, type Player } from './accounts';
import { Bank } from './bank';
import { openDatabase } from './db';
import { PlayerError } from './errors';
import { GOOGLE_KEYS, verifyLogin } from './login';
import { loadSnapshot, saveSnapshot } from './snapshot';
import { TIMING, Table, type TableEvents, type Timing } from './table';

/** Буквы кода стола: без I и O, их путают с 1 и 0. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 4;
/** Мобильная сеть может пропасть, не закрыв соединение, — раз в это время проверяем, жив ли клиент. */
const PING_INTERVAL = 30_000;

export interface ServerOptions {
  port: number;
  host?: string;
  timing?: Timing;
  /** Файл базы с профилями; по умолчанию база в памяти (для тестов). */
  database?: string;
  /** Файл снимка: при выключении сервер сохраняет в него столы, при запуске — поднимает их обратно. */
  stateFile?: string;
  /** Принимать тестовый вход вместо настоящих сервисов — только для разработки. */
  testLogin?: boolean;
  /** Ключи подписи Google для проверки входа; в тестах — свои. */
  googleKeys?: JWTVerifyGetKey;
  /** Запросы к Google при проверке входа; в тестах — подставной Google. */
  googleFetch?: typeof fetch;
  /** Часы для ежедневного бонуса; в тестах — свои. */
  now?: () => number;
}

export interface BlotServer {
  port: number;
  close(): Promise<void>;
}

/** Кто на этом соединении: игрок появляется после hello с действующим токеном или после входа через сервис. */
interface Session {
  greeted: boolean;
  /** Соединение только для профиля: без места за столом, другое устройство не вытесняет. */
  profileOnly: boolean;
  player: Player | null;
  token: string;
  clone: CloneRules;
}

function send(socket: WebSocket | undefined, message: ServerMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function report(socket: WebSocket, error: unknown): void {
  if (error instanceof PlayerError) return send(socket, { t: 'error', code: error.code });
  console.error(error);
  send(socket, { t: 'error', code: 'internal' });
}

/** Сервер сетевой игры: WebSocket по адресу /ws. */
export async function startServer({
  port,
  host,
  timing = TIMING,
  database = ':memory:',
  stateFile,
  testLogin = false,
  googleKeys = GOOGLE_KEYS,
  googleFetch = fetch,
  now = Date.now,
}: ServerOptions): Promise<BlotServer> {
  const db = openDatabase(database);
  const accounts = new Accounts(db);
  const bank = new Bank(db, now, (player) => send(sockets.get(player.id), { t: 'account', account: info(player) }));
  const tables = new Map<string, Table>();
  /** За каким столом игрок (по id игрока). */
  const tableOf = new Map<string, Table>();
  const sockets = new Map<string, WebSocket>();

  function info(player: Player): AccountInfo {
    return { ...accounts.info(player), balance: bank.balance(player) };
  }

  const events: TableEvents = {
    change(table) {
      for (const player of table.players()) {
        send(sockets.get(player.id), { t: 'table', table: table.stateFor(player.id) });
      }
    },
    close(table) {
      tables.delete(table.code);
      for (const [playerId, t] of tableOf) {
        if (t !== table) continue;
        tableOf.delete(playerId);
        send(sockets.get(playerId), { t: 'table', table: null });
      }
    },
  };

  function restore(file: string): void {
    const snapshot = loadSnapshot(file);
    if (!snapshot) return;
    const byId = new Map<string, Player>();
    for (const saved of snapshot.players) {
      const player = accounts.player(saved.id);
      if (!player) continue;
      player.clone = rulesFrom(saved.clone);
      byId.set(player.id, player);
    }
    for (const saved of snapshot.tables) {
      try {
        const table = Table.restore(saved, byId, timing, events, bank);
        tables.set(table.code, table);
        for (const player of table.players()) tableOf.set(player.id, table);
      } catch (error) {
        console.error(`Стол ${saved.code} из снимка не восстановлен:`, error);
      }
    }
    console.log(`Из снимка: столов ${tables.size}`);
  }

  function save(file: string): void {
    try {
      const seated = [...tables.values()].flatMap((table) => table.players());
      saveSnapshot(file, seated, [...tables.values()].map((table) => table.snapshot()));
    } catch (error) {
      console.error('Снимок не сохранён, столы при перезапуске сбросятся:', error);
    }
  }

  function newCode(): string {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    } while (tables.has(code));
    return code;
  }

  function openTable(mode: TableMode, listed: boolean): Table {
    const table = new Table(newCode(), mode, listed, timing, events, bank);
    tables.set(table.code, table);
    return table;
  }

  /** Пересесть за этот стол, встав из-за прежнего. Если сесть нельзя, игрок остаётся, где был. */
  function seat(player: Player, table: Table): void {
    if (tableOf.get(player.id) === table) return;
    const previous = tableOf.get(player.id);
    table.join(player);
    tableOf.set(player.id, table);
    if (previous) previous.leave(player.id);
  }

  function leaveTable(player: Player): void {
    const table = tableOf.get(player.id);
    if (!table) return;
    tableOf.delete(player.id);
    table.leave(player.id);
  }

  /** Это соединение теперь за игрока: его прежнее соединение (другое устройство, вкладка) закрывается. */
  function bind(socket: WebSocket, player: Player): void {
    const previous = sockets.get(player.id);
    if (previous && previous !== socket) previous.close(CLOSE_REPLACED, 'replaced');
    sockets.set(player.id, socket);
    tableOf.get(player.id)?.setOnline(player.id, true);
  }

  function hello(socket: WebSocket, session: Session, message: Extract<ClientMessage, { t: 'hello' }>): void {
    session.greeted = true;
    session.profileOnly = message.profileOnly === true;
    session.clone = message.clone ? rulesFrom(message.clone) : DEFAULT_RULES;
    const player = message.token === undefined ? null : accounts.byToken(message.token);
    if (!player) return send(socket, { t: 'signed-out', testLogin });
    signedIn(socket, session, player, message.token!);
  }

  function signedIn(socket: WebSocket, session: Session, player: Player, token: string): void {
    player.clone = session.clone;
    session.player = player;
    session.token = token;
    const bonus = bank.dailyBonus(player);
    send(socket, { t: 'welcome', token, account: info(player), testLogin, ...(bonus > 0 && { bonus }) });
    if (session.profileOnly) return;
    if (!tableOf.has(player.id)) send(socket, { t: 'table', table: null });
    bind(socket, player);
  }

  /** Вход через сервис: до входа — в профиль (новый, если вход новый), после — привязка ещё одного сервиса. */
  async function login(socket: WebSocket, session: Session, message: Extract<ClientMessage, { t: 'login' }>) {
    const verified = await verifyLogin(message.provider, message.credential, { testLogin, googleKeys, googleFetch });
    // Пока сервис подтверждал вход, игрок мог отключиться.
    if (socket.readyState !== WebSocket.OPEN) return;
    const { player } = session;
    if (!player) {
      const signIn = accounts.signIn(message.provider, verified.subject, verified.name);
      if (signIn.created) bank.open(signIn.player);
      return signedIn(socket, session, signIn.player, signIn.token);
    }
    if (!accounts.link(player, message.provider, verified.subject)) throw new PlayerError('login-taken');
    send(socket, { t: 'account', account: info(player) });
  }

  /** Сесть за новый стол можно, только если хватает фишек на ставку. */
  function mustAffordStake(player: Player): void {
    if (bank.balance(player) < STAKE) throw new PlayerError('no-chips');
  }

  function handle(socket: WebSocket, session: Session, message: Exclude<ClientMessage, { t: 'hello' | 'login' }>): void {
    const player = session.player!;
    switch (message.t) {
      case 'find': {
        const current = tableOf.get(player.id);
        if (current?.listed && current.mode === message.mode && current.status === 'lobby') {
          return send(socket, { t: 'table', table: current.stateFor(player.id) });
        }
        mustAffordStake(player);
        const open = [...tables.values()].find(
          (t) => t.listed && t.mode === message.mode && t.status === 'lobby' && t.hasFreeSeat(),
        );
        return seat(player, open ?? openTable(message.mode, true));
      }
      case 'create':
        mustAffordStake(player);
        return seat(player, openTable(message.mode, false));
      case 'join': {
        const table = tables.get(message.code);
        if (!table) throw new PlayerError('not-found');
        if (tableOf.get(player.id) === table) return send(socket, { t: 'table', table: table.stateFor(player.id) });
        mustAffordStake(player);
        return seat(player, table);
      }
      case 'leave':
        leaveTable(player);
        send(socket, { t: 'table', table: null });
        return;
      case 'logout':
        accounts.logout(session.token);
        socket.close(CLOSE_LOGGED_OUT, 'logged out');
        return;
      case 'clone':
        // Боты спрашивают настройку на каждом ходу, так что новая действует сразу.
        player.clone = rulesFrom(message.clone);
        return;
      case 'rename': {
        accounts.rename(player, message.name);
        send(socket, { t: 'account', account: info(player) });
        const table = tableOf.get(player.id);
        if (table) events.change(table);
        return;
      }
    }
    const table = tableOf.get(player.id);
    if (!table) throw new PlayerError('not-at-table');
    if (message.t === 'sit') table.sit(player.id, message.seat);
    else if (message.t === 'start') table.start(player.id);
    else table.move(player.id, message.move);
  }

  if (stateFile) restore(stateFile);

  const http = createServer((_request, response) => response.writeHead(404).end());
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
  const alive = new WeakSet<WebSocket>();

  wss.on('connection', (socket) => {
    const session: Session = { greeted: false, profileOnly: false, player: null, token: '', clone: DEFAULT_RULES };
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));

    socket.on('message', (data) => {
      const message = parseClientMessage(String(data));
      try {
        if (!message) throw new PlayerError('bad-message');
        if (message.t === 'hello') {
          if (session.greeted) throw new PlayerError('bad-message');
          hello(socket, session, message);
        } else if (message.t === 'login') {
          if (!session.greeted) throw new PlayerError('bad-message');
          login(socket, session, message).catch((error) => report(socket, error));
        } else if (!session.player) {
          throw new PlayerError('bad-message');
        } else {
          handle(socket, session, message);
        }
      } catch (error) {
        report(socket, error);
      }
    });

    socket.on('close', () => {
      const { player } = session;
      if (!player || sockets.get(player.id) !== socket) return;
      sockets.delete(player.id);
      tableOf.get(player.id)?.setOnline(player.id, false);
    });
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
    }
  }, PING_INTERVAL);

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, host, resolve);
  });

  let closing: Promise<void> | null = null;
  return {
    port: (http.address() as AddressInfo).port,
    /** Выключить сервер (повторный вызов ждёт того же). Со снимком столы сохраняются, игроки переподключатся к следующему запуску. */
    close: () =>
      (closing ??= new Promise((resolve) => {
        clearInterval(heartbeat);
        if (stateFile) save(stateFile);
        for (const table of tables.values()) table.stop();
        for (const socket of wss.clients) socket.terminate();
        wss.close();
        http.close(() => {
          db.close();
          resolve();
        });
      })),
  };
}
