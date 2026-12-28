import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { cardId, type Action } from '@blot/engine';
import { chooseAction } from '@blot/bots';
import {
  CLOSE_LOGGED_OUT,
  CLOSE_REPLACED,
  GOOGLE_CLIENT_ID,
  type AccountInfo,
  type ClientMessage,
  type ErrorCode,
  type LoginProvider,
  type Move,
  type ServerMessage,
  type TableState,
} from '@blot/protocol';
import { GOOGLE_TOKEN_INFO, GOOGLE_USER_INFO } from '../src/login';
import { startServer, type BlotServer } from '../src/server';
import { TIMING, type Timing } from '../src/table';

/** Без пауз между ходами, чтобы партия шла мгновенно; время на ход — с запасом. */
const FAST: Timing = { ...TIMING, bid: 0, play: 0, declare: 0, trick: 0, redeal: 0, result: 0, turn: 60_000, grace: 0 };

const servers: BlotServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

async function serve(timing: Partial<Timing> = {}): Promise<number> {
  const server = await startServer({ port: 0, host: '127.0.0.1', timing: { ...FAST, ...timing }, testLogin: true });
  servers.push(server);
  return server.port;
}

function withoutSeat({ seat: _, ...move }: Action): Move {
  return move as Move;
}

/** Клиент для тестов: всё, что пришло, лежит по порядку, next ждёт следующее подходящее. */
class Client {
  readonly received: ServerMessage[] = [];
  token = '';
  account: AccountInfo = { name: '', logins: [], balance: 0 };
  /** Ежедневный бонус, начисленный при этом входе. */
  bonus: number | undefined;
  /** Вызывается на каждое состояние стола — так клиент может сам ходить. */
  onTable?: (table: TableState) => void;
  private cursor = 0;
  private wake?: () => void;

  private constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => {
      const message = JSON.parse(String(data)) as ServerMessage;
      this.received.push(message);
      if (message.t === 'table' && message.table) this.onTable?.(message.table);
      this.wake?.();
    });
  }

  /** Подключиться с токеном прошлого входа (или без него); signedIn — сервер принял токен. */
  static async open(port: number, token?: string, clone?: number[], profileOnly?: boolean): Promise<Client> {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await once(socket, 'open');
    const client = new Client(socket);
    client.send({ t: 'hello', ...(token !== undefined && { token }), ...(clone && { clone }), ...(profileOnly && { profileOnly }) });
    await client.answer();
    return client;
  }

  /** Новое устройство входит тестовым аккаунтом (TEST_ACCOUNTS: 1 — Аня, 2 — Борис, 3 — Вика, 4 — Гена). */
  static async signIn(port: number, account: string, provider: LoginProvider = 'google', clone?: number[]): Promise<Client> {
    const client = await Client.open(port, undefined, clone);
    client.send({ t: 'login', provider, credential: `test:${account}` });
    await client.answer();
    return client;
  }

  signedIn = false;

  private async answer(): Promise<void> {
    const message = await this.next((m) => m.t === 'welcome' || m.t === 'signed-out' || m.t === 'error');
    if (message.t === 'error') throw new Error(`Сервер ответил ошибкой ${message.code}`);
    this.signedIn = message.t === 'welcome';
    if (message.t === 'welcome') {
      this.token = message.token;
      this.account = message.account;
      this.bonus = message.bonus;
    }
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  async next(test: (message: ServerMessage) => boolean): Promise<ServerMessage> {
    for (;;) {
      while (this.cursor < this.received.length) {
        const message = this.received[this.cursor++];
        if (test(message)) return message;
      }
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }

  async table(test: (table: TableState) => boolean = () => true): Promise<TableState> {
    const message = await this.next((m) => m.t === 'table' && m.table !== null && test(m.table));
    return (message as { table: TableState }).table;
  }

  latest(): TableState | null {
    const message = this.received.findLast((m) => m.t === 'table');
    return message?.t === 'table' ? message.table : null;
  }

  /** Последнее состояние стола, если оно подходит, иначе следующее подходящее. */
  async until(test: (table: TableState) => boolean): Promise<TableState> {
    const latest = this.latest();
    if (latest && test(latest)) return latest;
    return this.table(test);
  }

  async nextAccount(): Promise<AccountInfo> {
    const message = await this.next((m) => m.t === 'account');
    return (message as { account: AccountInfo }).account;
  }

  async error(): Promise<ErrorCode> {
    const message = await this.next((m) => m.t === 'error');
    return (message as { code: ErrorCode }).code;
  }

  /** Ходить ботом, когда приходит свой ход (и сразу, если он уже пришёл). */
  autoplay(): void {
    this.onTable = (table) => {
      const view = table.game?.view;
      if (table.status !== 'playing' || !view || view.turn !== view.seat) return;
      const action = chooseAction(view);
      if (action) this.send({ t: 'move', move: withoutSeat(action) });
    };
    const latest = this.latest();
    if (latest) this.onTable(latest);
  }
}

describe('сервер', () => {
  it('матч с тремя ботами идёт до конца, игрок получает только свою руку', async () => {
    const port = await serve();
    const me = await Client.signIn(port, '1');
    me.autoplay();
    me.send({ t: 'create', mode: 'team' });
    await me.table();
    me.send({ t: 'start' });

    const final = await me.table((t) => t.status === 'finished');
    const game = final.game!;
    expect(game.winner).not.toBeNull();
    expect(Math.max(...game.scores)).toBeGreaterThanOrEqual(game.target);
    expect(me.received.filter((m) => m.t === 'error')).toEqual([]);

    for (const message of me.received) {
      if (message.t !== 'table' || !message.table?.game) continue;
      const { view } = message.table.game;
      expect(view.seat).toBe(0);
      expect(view.hand).toHaveLength(view.handSizes[0]);
      expect(view).not.toHaveProperty('hands');
    }
  }, 60_000);

  it('поиск: первый создаёт лобби, следующие садятся к нему, полный стол начинает партию сам', async () => {
    const port = await serve();
    const clients = await Promise.all(['1', '2', '3', '4'].map((id) => Client.signIn(port, id)));
    const codes = [];
    for (const client of clients) {
      client.send({ t: 'find', mode: 'team' });
      codes.push((await client.table()).code);
    }
    expect(new Set(codes).size).toBe(1);

    const tables = await Promise.all(clients.map((c) => c.until((t) => t.status === 'playing')));
    expect(tables[0].seats.map((s) => (s?.kind === 'human' ? s.name : null))).toEqual(['Аня', 'Вика', 'Борис', 'Гена']);
    const views = tables.map((t) => t.game!.view);
    expect(views.map((v) => v.seat)).toEqual([0, 2, 1, 3]);
    expect(new Set(views.flatMap((v) => v.hand.map(cardId))).size).toBe(32);

    // В начале торга сказать «пас» можно только в свой ход.
    const waiting = clients[views.findIndex((v) => v.turn !== v.seat)];
    waiting.send({ t: 'move', move: { type: 'pass' } });
    expect(await waiting.error()).toBe('illegal-move');

    const fifth = await Client.signIn(port, '5');
    fifth.send({ t: 'find', mode: 'team' });
    const next = await fifth.table();
    expect(next.code).not.toBe(codes[0]);
    expect(next.status).toBe('lobby');
  });

  it('один на один: люди друг против друга, партнёры — боты, партия идёт до конца', async () => {
    const port = await serve();
    const a = await Client.signIn(port, '1');
    const b = await Client.signIn(port, '2', 'google', [1, 2, 3]);
    a.autoplay();
    b.autoplay();

    a.send({ t: 'find', mode: 'duel' });
    const lobby = await a.table();
    expect(lobby.mode).toBe('duel');
    expect(lobby.seats).toEqual([{ kind: 'human', name: 'Аня', online: true }, null, { kind: 'bot' }, { kind: 'bot' }]);

    // Стол другого режима в поиск не попадает.
    b.send({ t: 'find', mode: 'team' });
    expect((await b.table()).code).not.toBe(lobby.code);

    b.send({ t: 'find', mode: 'duel' });
    const started = await b.table();
    expect(started.code).toBe(lobby.code);
    expect(started.status).toBe('playing');
    expect(started.seat).toBe(1);

    const final = await a.table((t) => t.status === 'finished');
    expect(final.game!.winner).not.toBeNull();
    expect([...a.received, ...b.received].filter((m) => m.t === 'error')).toEqual([]);
  }, 60_000);

  it('стол по коду не попадает в поиск; начать раньше может только создатель', async () => {
    const port = await serve();
    const [a, b, c] = await Promise.all(['1', '2', '3'].map((id) => Client.signIn(port, id)));

    a.send({ t: 'join', code: 'ZZZZ' });
    expect(await a.error()).toBe('not-found');

    a.send({ t: 'create', mode: 'team' });
    const { code } = await a.table();
    b.send({ t: 'find', mode: 'team' });
    expect((await b.table()).code).not.toBe(code);

    b.send({ t: 'join', code: code.toLowerCase() });
    expect((await b.table()).seat).toBe(2);
    b.send({ t: 'start' });
    expect(await b.error()).toBe('not-host');

    a.send({ t: 'start' });
    const started = await a.table((t) => t.status === 'playing');
    expect(started.seats.map((s) => s?.kind)).toEqual(['human', 'bot', 'human', 'bot']);

    c.send({ t: 'join', code });
    expect(await c.error()).toBe('started');
  });

  it('если игрок не ходит, по истечении времени за него ходит бот', async () => {
    const port = await serve({ turn: 50 });
    const me = await Client.signIn(port, '1');
    me.send({ t: 'create', mode: 'team' });
    await me.table();
    me.send({ t: 'start' });

    const myTurn = await me.table((t) => t.game?.view.turn === 0);
    expect(myTurn.game!.turnTimeLeft).toBeGreaterThan(0);
    const after = await me.table((t) => t.game!.view.bidding.calls.some((call) => call.seat === 0));
    expect(after.status).toBe('playing');
  });

  it('за отключившегося ходит бот, а вернувшись, он садится на своё место', async () => {
    const port = await serve();
    const a = await Client.signIn(port, '1');
    const b = await Client.signIn(port, '2');
    a.autoplay();
    a.send({ t: 'create', mode: 'team' });
    const { code } = await a.table();
    b.send({ t: 'join', code });
    await b.table();
    a.send({ t: 'start' });
    await b.table((t) => t.status === 'playing');

    b.socket.close();
    await a.table((t) => t.seats[2]?.kind === 'human' && !t.seats[2].online);
    await a.table((t) => t.game!.view.bidding.calls.some((call) => call.seat === 2));

    const back = await Client.open(port, b.token);
    expect(back.token).toBe(b.token);
    const table = await back.table();
    expect(table.seat).toBe(2);
    expect(table.status).not.toBe('lobby');
    expect(table.seats[2]).toEqual({ kind: 'human', name: 'Борис', online: true });
  });

  it('отключившемуся даётся время вернуться, прежде чем за него сходит бот', async () => {
    const port = await serve({ grace: 60_000 });
    const a = await Client.signIn(port, '1');
    const b = await Client.signIn(port, '2');
    a.autoplay();
    a.send({ t: 'create', mode: 'team' });
    const { code } = await a.table();
    b.send({ t: 'join', code });
    await b.table();
    a.send({ t: 'start' });
    await b.table((t) => t.game?.view.turn === t.seat);

    b.socket.close();
    await a.table((t) => t.seats[2]?.kind === 'human' && !t.seats[2].online);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(a.latest()!.game!.view.turn).toBe(2);

    const back = await Client.open(port, b.token);
    expect((await back.table()).game!.view.turn).toBe(2);
  });

  it('новую настройку клона игрок присылает посреди игры — сервер берёт её сразу', async () => {
    const stateFile = join(mkdtempSync(join(tmpdir(), 'blot-')), 'state.json');
    const server = await startServer({ port: 0, host: '127.0.0.1', stateFile, timing: FAST, testLogin: true });
    servers.push(server);
    const a = await Client.signIn(server.port, '1', 'google', [1, 2, 3]);
    a.send({ t: 'create', mode: 'duel' });
    await a.table();
    a.send({ t: 'clone', clone: [5, 7, 99] });
    a.send({ t: 'clone', clone: 'все' as never });
    expect(await a.error()).toBe('bad-message');

    // Настройка игрока за столом попадает в снимок — по нему видно, что сервер её принял.
    await server.close();
    const snapshot = JSON.parse(readFileSync(stateFile, 'utf8')) as { players: { clone: number[] }[] };
    expect(snapshot.players.map((p) => p.clone)).toEqual([[5, 7]]);
  });

  it('перезапуск со снимком: партия продолжается, все на своих местах', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'blot-'));
    const stateFile = join(dir, 'state.json');
    const database = join(dir, 'blot.db');
    const options = { port: 0, host: '127.0.0.1', database, stateFile, timing: { ...FAST, grace: 60_000 }, testLogin: true };
    const first = await startServer(options);
    servers.push(first);
    const a = await Client.signIn(first.port, '1');
    const b = await Client.signIn(first.port, '2', 'google', [1, 2, 3]);
    a.autoplay();
    b.autoplay();
    a.send({ t: 'create', mode: 'team' });
    const { code } = await a.table();
    b.send({ t: 'join', code });
    await b.table();
    a.send({ t: 'start' });
    await a.table((t) => (t.game?.view.tricks.length ?? 0) >= 3);

    // Люди перестают ходить: боты доходят до хода человека, и стол замирает.
    a.onTable = undefined;
    b.onTable = undefined;
    await new Promise((resolve) => setTimeout(resolve, 200));
    const before = a.latest()!;
    expect([0, 2]).toContain(before.game!.view.turn);

    await first.close();
    expect(existsSync(stateFile)).toBe(true);
    const second = await startServer(options);
    servers.push(second);
    expect(existsSync(stateFile)).toBe(false);

    const a2 = await Client.open(second.port, a.token);
    const back = await a2.table();
    expect(back.code).toBe(code);
    expect(back.seat).toBe(0);
    expect(back.status).toBe('playing');
    expect(back.game!.view).toEqual(before.game!.view);
    expect(back.game!.scores).toEqual(before.game!.scores);
    expect(back.seats[2]).toEqual({ kind: 'human', name: 'Борис', online: false });

    a2.autoplay();
    const b2 = await Client.open(second.port, b.token);
    expect((await b2.table()).seat).toBe(2);
    b2.autoplay();
    const final = await a2.table((t) => t.status === 'finished');
    expect(final.game!.winner).not.toBeNull();
    expect([...a2.received, ...b2.received].filter((m) => m.t === 'error')).toEqual([]);
    // Аня и Борис — партнёры против ботов: выиграли — вернули ставки, проиграли — потеряли (поставили до перезапуска).
    const chips = final.game!.chips;
    expect(chips === 0 || chips === -50).toBe(true);
    expect((await Client.open(second.port, b2.token)).account.balance).toBe(1000 + chips!);
  }, 60_000);

  it('снимок испорчен или от другой версии — сервер начинает с пустыми столами', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'blot-'));
    for (const [name, text] of [
      ['broken.json', '{oops'],
      ['old.json', JSON.stringify({ version: 999, players: [], tables: [] })],
    ]) {
      const stateFile = join(dir, name);
      writeFileSync(stateFile, text);
      const server = await startServer({ port: 0, host: '127.0.0.1', stateFile, timing: FAST, testLogin: true });
      servers.push(server);
      const me = await Client.signIn(server.port, '1');
      me.send({ t: 'find', mode: 'duel' });
      expect((await me.table()).status).toBe('lobby');
    }
  });

  it('создатель ушёл — стол переходит к другому; ушли все — стол закрыт', async () => {
    const port = await serve();
    const a = await Client.signIn(port, '1');
    const b = await Client.signIn(port, '2');
    a.send({ t: 'create', mode: 'team' });
    const { code } = await a.table();
    b.send({ t: 'join', code });
    await b.table();

    a.send({ t: 'leave' });
    const left = await b.table((t) => t.seats[0] === null);
    expect(left.host).toBe(2);

    b.send({ t: 'leave' });
    await b.next((m) => m.t === 'table' && m.table === null);
    a.send({ t: 'join', code });
    expect(await a.error()).toBe('not-found');
  });

  it('сообщения не по протоколу и ходы без стола отклоняются', async () => {
    const port = await serve();
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await once(socket, 'open');
    socket.send(JSON.stringify({ t: 'find', mode: 'team' }));
    const [data] = await once(socket, 'message');
    expect(JSON.parse(String(data))).toEqual({ t: 'error', code: 'bad-message' });
    socket.close();

    const me = await Client.signIn(port, '1');
    me.send({ t: 'move', move: { type: 'pass' } });
    expect(await me.error()).toBe('not-at-table');
  });
});

describe('профили', () => {
  async function serveAccounts(options: { database?: string; testLogin?: boolean } = {}): Promise<BlotServer> {
    const server = await startServer({ port: 0, host: '127.0.0.1', timing: FAST, testLogin: true, ...options });
    servers.push(server);
    return server;
  }

  it('без входа можно только войти: нет токена или он чужой — signed-out, остальное отклоняется', async () => {
    const { port } = await serveAccounts();
    const stranger = await Client.open(port);
    expect(stranger.signedIn).toBe(false);
    stranger.send({ t: 'find', mode: 'duel' });
    expect(await stranger.error()).toBe('bad-message');
    expect((await Client.open(port, 'не-токен')).signedIn).toBe(false);
  });

  it('первый вход заводит профиль с именем из сервиса; с другого устройства — тот же профиль', async () => {
    const { port } = await serveAccounts();
    const phone = await Client.signIn(port, '1');
    expect(phone.account).toEqual({ name: 'Аня', logins: ['google'], balance: 1000 });

    const phoneClosed = once(phone.socket, 'close');
    const pc = await Client.signIn(port, '1');
    expect(pc.account).toEqual({ name: 'Аня', logins: ['google'], balance: 1000 });
    // В профиль вошли с другого устройства — прежнее соединение закрыто.
    expect((await phoneClosed)[0]).toBe(CLOSE_REPLACED);

    const again = await Client.open(port, pc.token);
    expect(again.account).toEqual({ name: 'Аня', logins: ['google'], balance: 1000 });
    expect((await Client.signIn(port, '2')).account.name).toBe('Борис');
  });

  it('к профилю привязывается второй сервис; вход другого профиля привязать нельзя', async () => {
    const { port } = await serveAccounts();
    const a = await Client.signIn(port, '1');
    a.send({ t: 'login', provider: 'telegram', credential: 'test:1' });
    expect(await a.nextAccount()).toEqual({ name: 'Аня', logins: ['google', 'telegram'], balance: 1000 });

    const b = await Client.signIn(port, '2', 'telegram');
    expect(b.account.logins).toEqual(['telegram']);
    a.send({ t: 'login', provider: 'telegram', credential: 'test:2' });
    expect(await a.error()).toBe('login-taken');

    // Привязанный Telegram ведёт в тот же профиль.
    expect((await Client.signIn(port, '1', 'telegram')).account.logins).toEqual(['google', 'telegram']);
  });

  it('выход: токен устройства больше не действует, войти можно снова', async () => {
    const { port } = await serveAccounts();
    const a = await Client.signIn(port, '1');
    const closed = once(a.socket, 'close');
    a.send({ t: 'logout' });
    expect((await closed)[0]).toBe(CLOSE_LOGGED_OUT);

    expect((await Client.open(port, a.token)).signedIn).toBe(false);
    expect((await Client.signIn(port, '1')).account).toEqual({ name: 'Аня', logins: ['google'], balance: 1000 });
  });

  it('соединение только для профиля видит баланс, но не садится за стол и не вытесняет игру', async () => {
    const { port } = await serveAccounts();
    const game = await Client.signIn(port, '1');
    game.send({ t: 'create', mode: 'team' });
    await game.table();

    const menu = await Client.open(port, game.token, undefined, true);
    expect(menu.account.balance).toBe(1000);
    menu.socket.close();
    await once(menu.socket, 'close');

    game.send({ t: 'rename', name: 'Анна' });
    expect((await game.table()).seats[0]).toEqual({ kind: 'human', name: 'Анна', online: true });
    expect(game.socket.readyState).toBe(WebSocket.OPEN);
    expect(menu.received.some((m) => m.t === 'table')).toBe(false);
  });

  it('новое имя видно в профиле и за столом', async () => {
    const { port } = await serveAccounts();
    const a = await Client.signIn(port, '1');
    a.send({ t: 'create', mode: 'team' });
    await a.table();
    a.send({ t: 'rename', name: '  Анна  ' });
    expect((await a.nextAccount()).name).toBe('Анна');
    expect((await a.table()).seats[0]).toEqual({ kind: 'human', name: 'Анна', online: true });
  });

  it('профили и входы переживают перезапуск сервера', async () => {
    const database = join(mkdtempSync(join(tmpdir(), 'blot-')), 'blot.db');
    const first = await serveAccounts({ database });
    const a = await Client.signIn(first.port, '3', 'telegram');
    a.send({ t: 'rename', name: 'Виктория' });
    await a.nextAccount();
    await first.close();

    const second = await serveAccounts({ database });
    expect((await Client.open(second.port, a.token)).account).toEqual({ name: 'Виктория', logins: ['telegram'], balance: 1000 });
    expect((await Client.signIn(second.port, '3', 'telegram')).account.name).toBe('Виктория');
  });

  it('без включённого тестового входа заглушка не принимается', async () => {
    const { port } = await serveAccounts({ testLogin: false });
    const a = await Client.open(port);
    a.send({ t: 'login', provider: 'google', credential: 'test:1' });
    expect(await a.error()).toBe('login-failed');
  });
});

describe('вход через Google', () => {
  type KeyPair = Awaited<ReturnType<typeof generateKeyPair>>;
  /** Ключ «Google», которому доверяет сервер, и посторонний. */
  let google: KeyPair;
  let stranger: KeyPair;
  let googleKeys: JWTVerifyGetKey;

  beforeAll(async () => {
    [google, stranger] = await Promise.all([generateKeyPair('RS256'), generateKeyPair('RS256')]);
    googleKeys = createLocalJWKSet({ keys: [{ ...(await exportJWK(google.publicKey)), kid: 'google' }] });
  });

  /** Токен, как его выдаёт Google; claims — что в нём заменить. */
  function googleToken(claims: JWTPayload = {}, key = google.privateKey): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({
      iss: 'https://accounts.google.com',
      aud: GOOGLE_CLIENT_ID,
      sub: '110248495921238986420',
      name: 'Анна Петросян',
      given_name: 'Анна',
      email: 'anna@example.com',
      iat: now,
      exp: now + 3600,
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'google' })
      .sign(key);
  }

  /** Токены доступа, которые знает подставной Google: кому и какой игре выдан каждый. */
  const ACCESS: Record<string, { aud: string; sub: string; name: string }> = {
    'ya29.anna-1': { aud: GOOGLE_CLIENT_ID, sub: '110248495921238986420', name: 'Анна Петросян' },
    'ya29.anna-2': { aud: GOOGLE_CLIENT_ID, sub: '110248495921238986420', name: 'Анна Петросян' },
    'ya29.other-site': { aud: 'другой-сайт.apps.googleusercontent.com', sub: '99', name: 'Чужой' },
  };

  /** Подставной Google: отвечает на вопросы сервера о токенах доступа из ACCESS. */
  const fakeGoogle: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.origin + url.pathname === GOOGLE_TOKEN_INFO) {
      const token = ACCESS[url.searchParams.get('access_token') ?? ''];
      if (!token) return Response.json({ error: 'invalid_token' }, { status: 400 });
      return Response.json({ aud: token.aud, azp: token.aud, sub: token.sub, scope: 'openid profile', expires_in: '3599' });
    }
    if (url.href === GOOGLE_USER_INFO) {
      const token = ACCESS[new Headers(init?.headers).get('authorization')?.replace(/^Bearer /, '') ?? ''];
      if (!token) return new Response(null, { status: 401 });
      return Response.json({ sub: token.sub, name: token.name, given_name: token.name.split(' ')[0] });
    }
    throw new Error(`Google не знает адрес ${url.href}`);
  };

  /** Боевой сервер: тестового входа нет. */
  async function serveGoogle(googleFetch: typeof fetch = fakeGoogle): Promise<number> {
    const server = await startServer({ port: 0, host: '127.0.0.1', timing: FAST, googleKeys, googleFetch });
    servers.push(server);
    return server.port;
  }

  async function login(port: number, credential: string, provider: LoginProvider = 'google'): Promise<ServerMessage> {
    const client = await Client.open(port);
    client.send({ t: 'login', provider, credential });
    return client.next((m) => m.t === 'welcome' || m.t === 'error');
  }

  it('вход с сайта: токен доступа Google заводит профиль, новый токен того же человека ведёт в тот же профиль', async () => {
    const port = await serveGoogle();
    const first = await login(port, 'ya29.anna-1');
    expect(first).toMatchObject({ t: 'welcome', account: { name: 'Анна Петросян', logins: ['google'], balance: 1000 } });
    const again = await login(port, 'ya29.anna-2');
    expect(again).toMatchObject({ t: 'welcome', account: { name: 'Анна Петросян' } });
    // ID-токен с Android и токен доступа с сайта — один и тот же человек в Google, значит, тот же профиль.
    expect(await login(port, await googleToken({ name: 'Аня' }))).toMatchObject({ t: 'welcome', account: { name: 'Анна Петросян' } });
  });

  it('токен доступа другого сайта, неизвестный Google или при недоступном Google — вход не принимается', async () => {
    const port = await serveGoogle();
    for (const token of ['ya29.other-site', 'ya29.unknown']) {
      expect(await login(port, token)).toEqual({ t: 'error', code: 'login-failed' });
    }
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const offline = await serveGoogle(() => Promise.reject(new TypeError('fetch failed')));
    expect(await login(offline, 'ya29.anna-1')).toEqual({ t: 'error', code: 'login-failed' });
    expect(quiet).toHaveBeenCalled();
    quiet.mockRestore();
  });

  it('ID-токен Google (вход на Android) заводит профиль с именем из Google; новый токен того же человека ведёт в тот же профиль', async () => {
    const port = await serveGoogle();
    const first = await login(port, await googleToken());
    expect(first).toMatchObject({ t: 'welcome', account: { name: 'Анна Петросян', logins: ['google'], balance: 1000 } });

    const phone = await Client.open(port, (first as Extract<ServerMessage, { t: 'welcome' }>).token);
    phone.send({ t: 'rename', name: 'Аня' });
    await phone.nextAccount();
    expect(await login(port, await googleToken())).toMatchObject({ t: 'welcome', account: { name: 'Аня' } });
  });

  it('длинное имя из Google заменяется коротким', async () => {
    const port = await serveGoogle();
    const token = await googleToken({ name: 'Анна-Мария Тер-Петросян', given_name: 'Анна-Мария' });
    expect(await login(port, token)).toMatchObject({ t: 'welcome', account: { name: 'Анна-Мария' } });
  });

  it('ID-токен: чужая подпись, другой сайт, другой выдавший, истёкший срок — вход не принимается', async () => {
    const port = await serveGoogle();
    const past = Math.floor(Date.now() / 1000) - 7200;
    const bad = await Promise.all([
      googleToken({}, stranger.privateKey),
      googleToken({ aud: 'другой-сайт.apps.googleusercontent.com' }),
      googleToken({ iss: 'https://evil.example.com' }),
      googleToken({ iat: past, exp: past + 3600 }),
      googleToken({ sub: undefined }),
    ]);
    for (const token of [...bad, 'не-токен']) {
      expect(await login(port, token)).toEqual({ t: 'error', code: 'login-failed' });
    }
    // Токен Google не годится как вход через Telegram.
    expect(await login(port, await googleToken(), 'telegram')).toEqual({ t: 'error', code: 'login-failed' });
  });
});

describe('фишки', () => {
  it('новый профиль получает 1000; ежедневный бонус +100 — раз в календарный день по Еревану', async () => {
    let now = Date.parse('2026-12-18T10:00:00+04:00');
    const server = await startServer({ port: 0, host: '127.0.0.1', timing: FAST, testLogin: true, now: () => now });
    servers.push(server);
    const a = await Client.signIn(server.port, '1');
    expect(a.account.balance).toBe(1000);
    expect(a.bonus).toBeUndefined();

    now = Date.parse('2026-12-18T23:59:00+04:00');
    expect((await Client.open(server.port, a.token)).bonus).toBeUndefined();

    now = Date.parse('2026-12-19T00:01:00+04:00');
    const nextDay = await Client.open(server.port, a.token);
    expect(nextDay.bonus).toBe(100);
    expect(nextDay.account.balance).toBe(1100);
    expect((await Client.open(server.port, a.token)).bonus).toBeUndefined();
  });

  it('при старте у каждого человека списывается ставка 50; победитель забирает ставку проигравшего', async () => {
    const port = await serve();
    const a = await Client.signIn(port, '1');
    const b = await Client.signIn(port, '2');
    a.autoplay();
    b.autoplay();
    a.send({ t: 'find', mode: 'duel' });
    await a.table();
    b.send({ t: 'find', mode: 'duel' });
    // Новый баланс приходит раньше состояния стола с начатой партией.
    expect((await b.nextAccount()).balance).toBe(950);
    expect((await b.table()).stake).toBe(50);
    expect((await a.nextAccount()).balance).toBe(950);

    const final = await a.table((t) => t.status === 'finished');
    const aWon = final.game!.winner === 0;
    expect(final.game!.chips).toBe(aWon ? 50 : -50);
    expect((await b.until((t) => t.status === 'finished')).game!.chips).toBe(aWon ? -50 : 50);
    expect((await Client.open(port, a.token)).account.balance).toBe(aWon ? 1050 : 950);
    expect((await Client.open(port, b.token)).account.balance).toBe(aWon ? 950 : 1050);
  }, 60_000);

  it('ушедший посреди партии теряет ставку', async () => {
    const port = await serve();
    const a = await Client.signIn(port, '1');
    const b = await Client.signIn(port, '2');
    a.autoplay();
    a.send({ t: 'find', mode: 'duel' });
    await a.table();
    b.send({ t: 'find', mode: 'duel' });
    await b.table((t) => t.status === 'playing');
    b.send({ t: 'leave' });

    const final = await a.table((t) => t.status === 'finished');
    // Аня против двух ботов: выиграла — забрала и ставку Бориса, проиграла — ставки сгорели.
    expect(final.game!.chips).toBe(final.game!.winner === 0 ? 50 : -50);
    expect((await Client.open(port, b.token)).account.balance).toBe(950);
  }, 60_000);

  it('если фишек меньше ставки, за стол не пускают', async () => {
    const database = join(mkdtempSync(join(tmpdir(), 'blot-')), 'blot.db');
    const server = await startServer({ port: 0, host: '127.0.0.1', database, timing: FAST, testLogin: true });
    servers.push(server);
    const a = await Client.signIn(server.port, '1');
    const db = new DatabaseSync(database);
    db.prepare("INSERT INTO ledger (account_id, amount, reason, created_at) SELECT id, -960, 'stake', 0 FROM accounts").run();
    db.close();

    a.send({ t: 'find', mode: 'duel' });
    expect(await a.error()).toBe('no-chips');
    a.send({ t: 'create', mode: 'team' });
    expect(await a.error()).toBe('no-chips');
  });
});
