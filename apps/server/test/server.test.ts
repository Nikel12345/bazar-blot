import { once } from 'node:events';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { cardId, type Action } from '@blot/engine';
import { chooseAction } from '@blot/bots';
import type { ClientMessage, ErrorCode, Move, ServerMessage, TableState } from '@blot/protocol';
import { startServer, type BlotServer } from '../src/server';
import { TIMING, type Timing } from '../src/table';

/** Без пауз между ходами, чтобы партия шла мгновенно; время на ход — с запасом. */
const FAST: Timing = { ...TIMING, bid: 0, play: 0, declare: 0, trick: 0, redeal: 0, result: 0, turn: 60_000 };

const servers: BlotServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

async function serve(timing: Partial<Timing> = {}): Promise<number> {
  const server = await startServer({ port: 0, host: '127.0.0.1', timing: { ...FAST, ...timing } });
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

  static async connect(port: number, name: string, token?: string, clone?: number[]): Promise<Client> {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await once(socket, 'open');
    const client = new Client(socket);
    client.send({ t: 'hello', name, ...(token !== undefined && { token }), ...(clone && { clone }) });
    const welcome = await client.next((m) => m.t === 'welcome');
    client.token = welcome.t === 'welcome' ? welcome.token : '';
    return client;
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

  /** Последнее состояние стола, если оно подходит, иначе следующее подходящее. */
  async until(test: (table: TableState) => boolean): Promise<TableState> {
    const latest = this.received.findLast((m) => m.t === 'table');
    if (latest?.t === 'table' && latest.table && test(latest.table)) return latest.table;
    return this.table(test);
  }

  async error(): Promise<ErrorCode> {
    const message = await this.next((m) => m.t === 'error');
    return (message as { code: ErrorCode }).code;
  }

  /** Ходить ботом, когда приходит свой ход. */
  autoplay(): void {
    this.onTable = (table) => {
      const view = table.game?.view;
      if (table.status !== 'playing' || !view || view.turn !== view.seat) return;
      const action = chooseAction(view);
      if (action) this.send({ t: 'move', move: withoutSeat(action) });
    };
  }
}

describe('сервер', () => {
  it('матч с тремя ботами идёт до конца, игрок получает только свою руку', async () => {
    const port = await serve();
    const me = await Client.connect(port, 'Аня');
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
    const clients = await Promise.all(['Аня', 'Борис', 'Вика', 'Гена'].map((n) => Client.connect(port, n)));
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

    const fifth = await Client.connect(port, 'Дима');
    fifth.send({ t: 'find', mode: 'team' });
    const next = await fifth.table();
    expect(next.code).not.toBe(codes[0]);
    expect(next.status).toBe('lobby');
  });

  it('один на один: люди друг против друга, партнёры — боты, партия идёт до конца', async () => {
    const port = await serve();
    const a = await Client.connect(port, 'Аня');
    const b = await Client.connect(port, 'Борис', undefined, [1, 2, 3]);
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
    const [a, b, c] = await Promise.all(['Аня', 'Борис', 'Вика'].map((n) => Client.connect(port, n)));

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
    const me = await Client.connect(port, 'Аня');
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
    const a = await Client.connect(port, 'Аня');
    const b = await Client.connect(port, 'Борис');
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

    const back = await Client.connect(port, 'Борис', b.token);
    expect(back.token).toBe(b.token);
    const table = await back.table();
    expect(table.seat).toBe(2);
    expect(table.status).not.toBe('lobby');
    expect(table.seats[2]).toEqual({ kind: 'human', name: 'Борис', online: true });
  });

  it('создатель ушёл — стол переходит к другому; ушли все — стол закрыт', async () => {
    const port = await serve();
    const a = await Client.connect(port, 'Аня');
    const b = await Client.connect(port, 'Борис');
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

    const me = await Client.connect(port, 'Аня');
    me.send({ t: 'move', move: { type: 'pass' } });
    expect(await me.error()).toBe('not-at-table');
  });
});
