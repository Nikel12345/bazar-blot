import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';
import { DEFAULT_RULES, rulesFrom } from '@blot/bots';
import { parseClientMessage, type ClientMessage, type ServerMessage, type TableMode } from '@blot/protocol';
import { Players, type Player } from './players';
import { TIMING, Table, TableError, type TableEvents, type Timing } from './table';

/** Буквы кода стола: без I и O, их путают с 1 и 0. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 4;
/** Мобильная сеть может пропасть, не закрыв соединение, — раз в это время проверяем, жив ли клиент. */
const PING_INTERVAL = 30_000;

export interface ServerOptions {
  port: number;
  host?: string;
  timing?: Timing;
}

export interface BlotServer {
  port: number;
  close(): Promise<void>;
}

function send(socket: WebSocket | undefined, message: ServerMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

/** Сервер сетевой игры: WebSocket по адресу /ws. */
export async function startServer({ port, host, timing = TIMING }: ServerOptions): Promise<BlotServer> {
  const players = new Players();
  const tables = new Map<string, Table>();
  /** За каким столом игрок (по id игрока). */
  const tableOf = new Map<string, Table>();
  const sockets = new Map<string, WebSocket>();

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

  function newCode(): string {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    } while (tables.has(code));
    return code;
  }

  function openTable(mode: TableMode, listed: boolean): Table {
    const table = new Table(newCode(), mode, listed, timing, events);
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

  function welcome(socket: WebSocket, hello: Extract<ClientMessage, { t: 'hello' }>): Player {
    const player = players.enter(hello.name, hello.clone ? rulesFrom(hello.clone) : DEFAULT_RULES, hello.token);
    const previous = sockets.get(player.id);
    // Тот же игрок вошёл с другого устройства или вкладки — старое соединение больше не нужно.
    if (previous && previous !== socket) previous.close(4000, 'replaced');
    sockets.set(player.id, socket);
    send(socket, { t: 'welcome', token: player.token, name: player.name });

    const table = tableOf.get(player.id);
    if (table) table.setOnline(player.id, true);
    else send(socket, { t: 'table', table: null });
    return player;
  }

  function handle(socket: WebSocket, player: Player, message: Exclude<ClientMessage, { t: 'hello' }>): void {
    switch (message.t) {
      case 'find': {
        const current = tableOf.get(player.id);
        if (current?.listed && current.mode === message.mode && current.status === 'lobby') {
          return send(socket, { t: 'table', table: current.stateFor(player.id) });
        }
        const open = [...tables.values()].find(
          (t) => t.listed && t.mode === message.mode && t.status === 'lobby' && t.hasFreeSeat(),
        );
        return seat(player, open ?? openTable(message.mode, true));
      }
      case 'create':
        return seat(player, openTable(message.mode, false));
      case 'join': {
        const table = tables.get(message.code);
        if (!table) throw new TableError('not-found');
        if (tableOf.get(player.id) === table) return send(socket, { t: 'table', table: table.stateFor(player.id) });
        return seat(player, table);
      }
      case 'leave':
        leaveTable(player);
        send(socket, { t: 'table', table: null });
        return;
    }
    const table = tableOf.get(player.id);
    if (!table) throw new TableError('not-at-table');
    if (message.t === 'sit') table.sit(player.id, message.seat);
    else if (message.t === 'start') table.start(player.id);
    else table.move(player.id, message.move);
  }

  const http = createServer((_request, response) => response.writeHead(404).end());
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
  const alive = new WeakSet<WebSocket>();

  wss.on('connection', (socket) => {
    let player: Player | null = null;
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));

    socket.on('message', (data) => {
      const message = parseClientMessage(String(data));
      try {
        if (!message) throw new TableError('bad-message');
        if (message.t === 'hello') {
          if (player) throw new TableError('bad-message');
          player = welcome(socket, message);
        } else if (!player) {
          throw new TableError('bad-message');
        } else {
          handle(socket, player, message);
        }
      } catch (error) {
        if (error instanceof TableError) return send(socket, { t: 'error', code: error.code });
        console.error(error);
        send(socket, { t: 'error', code: 'internal' });
      }
    });

    socket.on('close', () => {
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

  return {
    port: (http.address() as AddressInfo).port,
    close: () =>
      new Promise((resolve) => {
        clearInterval(heartbeat);
        for (const table of tables.values()) table.close();
        for (const socket of wss.clients) socket.terminate();
        wss.close();
        http.close(() => resolve());
      }),
  };
}
