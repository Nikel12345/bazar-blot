import { useCallback, useEffect, useRef, useState } from 'react';
import type { CloneRules } from '@blot/bots';
import type { ClientMessage, ErrorCode, ServerMessage, TableMode, TableState } from '@blot/protocol';

const TOKEN_KEY = 'blot.online.token';
/** Паузы перед повторными попытками подключиться. */
const RETRY_DELAYS = [500, 1000, 2000, 4000, 8000];
/** Этим кодом сервер закрывает соединение, когда тот же игрок вошёл в другой вкладке или на другом устройстве. */
const REPLACED = 4000;

/** connecting — первое подключение, open — на связи, lost — связь пропала и восстанавливается, replaced — вошли в другом месте. */
export type Link = 'connecting' | 'open' | 'lost' | 'replaced';

export interface OnlineTable {
  link: Link;
  table: TableState | null;
  /** Когда пришло состояние стола (по часам устройства) — от этого момента считается время на ход. */
  receivedAt: number;
  /** Последняя ошибка от сервера; at — чтобы одинаковые ошибки подряд тоже показывались. */
  error: { code: ErrorCode; at: number } | null;
  send: (message: ClientMessage) => void;
  leave: () => void;
}

function serverUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}/ws`;
}

/**
 * Связь с сервером сетевой игры. Пока игрок не за столом, ищет ему стол режима mode.
 * Связь пропала — переподключается и по токену возвращает игрока на его место.
 */
export function useOnlineTable(mode: TableMode, name: string, clone: CloneRules): OnlineTable {
  const [link, setLink] = useState<Link>('connecting');
  const [state, setState] = useState<{ table: TableState | null; at: number }>({ table: null, at: 0 });
  const [error, setError] = useState<OnlineTable['error']>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const leavingRef = useRef(false);
  const cloneRef = useRef(clone);
  cloneRef.current = clone;

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      const socket = new WebSocket(serverUrl());
      const post = (message: ClientMessage) => socket.send(JSON.stringify(message));
      socketRef.current = socket;

      socket.onopen = () => {
        const token = localStorage.getItem(TOKEN_KEY);
        post({ t: 'hello', name, clone: [...cloneRef.current], ...(token !== null && { token }) });
      };
      socket.onmessage = (event) => {
        if (stopped) return;
        const message = JSON.parse(String(event.data)) as ServerMessage;
        if (message.t === 'welcome') {
          attempt = 0;
          localStorage.setItem(TOKEN_KEY, message.token);
          setLink('open');
        } else if (message.t === 'table') {
          setState({ table: message.table, at: Date.now() });
          if (message.table === null && !leavingRef.current) post({ t: 'find', mode });
        } else {
          setError({ code: message.code, at: Date.now() });
        }
      };
      socket.onclose = (event) => {
        if (stopped) return;
        if (event.code === REPLACED) {
          setLink('replaced');
          return;
        }
        setLink('lost');
        retry = setTimeout(connect, RETRY_DELAYS[Math.min(attempt++, RETRY_DELAYS.length - 1)]);
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socketRef.current?.close();
    };
  }, [mode, name]);

  const leave = useCallback(() => {
    leavingRef.current = true;
    send({ t: 'leave' });
  }, [send]);

  return { link, table: state.table, receivedAt: state.at, error, send, leave };
}
