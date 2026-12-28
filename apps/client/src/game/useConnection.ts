import { useCallback, useEffect, useRef, useState } from 'react';
import type { CloneRules } from '@blot/bots';
import {
  CLOSE_LOGGED_OUT,
  CLOSE_REPLACED,
  type AccountInfo,
  type ClientMessage,
  type ErrorCode,
  type ServerMessage,
} from '@blot/protocol';

const TOKEN_KEY = 'blot.online.token';
const NAME_KEY = 'blot.online.name';
const BALANCE_KEY = 'blot.online.balance';
const LOGINS_KEY = 'blot.online.logins';
/** Паузы перед повторными попытками подключиться. */
const RETRY_DELAYS = [500, 1000, 2000, 4000, 8000];
/** Сколько секунд видно сообщение об ошибке или бонусе. */
const FLASH_SHOWN = 3000;

/** Выполнен ли вход на этом устройстве: сервер выдал токен. Без входа в игре ничего нельзя. */
export function hasProfile(): boolean {
  return localStorage.getItem(TOKEN_KEY) !== null;
}

/**
 * Профиль на момент последней связи с сервером: меню и экран профиля показывают его сразу,
 * не дожидаясь подключения. null — на устройстве ещё ничего не запомнено.
 */
export function savedAccount(): AccountInfo | null {
  const name = localStorage.getItem(NAME_KEY);
  const balance = localStorage.getItem(BALANCE_KEY);
  if (name === null || balance === null) return null;
  let logins: AccountInfo['logins'] = [];
  try {
    logins = JSON.parse(localStorage.getItem(LOGINS_KEY) ?? '[]') as AccountInfo['logins'];
  } catch {
    // испорченная запись — сервис привязки придёт с сервера
  }
  return { name, balance: Number(balance), logins };
}

function saveAccount(account: AccountInfo): void {
  localStorage.setItem(NAME_KEY, account.name);
  localStorage.setItem(BALANCE_KEY, String(account.balance));
  localStorage.setItem(LOGINS_KEY, JSON.stringify(account.logins));
}

/** Забыть вход на устройстве: вышли из профиля или сервер не принял токен. */
export function forgetProfile(): void {
  for (const key of [TOKEN_KEY, NAME_KEY, BALANCE_KEY, LOGINS_KEY]) localStorage.removeItem(key);
}

/** connecting — подключение, open — на связи, lost — связь пропала и восстанавливается, replaced — вошли в другом месте. */
export type Link = 'connecting' | 'open' | 'lost' | 'replaced';

export interface Connection {
  link: Link;
  /** Профиль, в котором это устройство; null — пока не подключились или вход не выполнен. */
  account: AccountInfo | null;
  /** Сервер не принял вход (токена нет, вышли из профиля): нужно войти через сервис. */
  signedOut: boolean;
  /** Сервер принимает тестовый вход вместо настоящих сервисов (только на разработке). */
  testLogin: boolean;
  /** Последняя ошибка от сервера; at — чтобы одинаковые ошибки подряд тоже показывались. */
  error: { code: ErrorCode; at: number } | null;
  /** Ежедневный бонус, начисленный при этом подключении. */
  bonus: { amount: number; at: number } | null;
  send: (message: ClientMessage) => void;
}

function serverUrl(): string {
  // В APK игра открыта с https://localhost — адрес сервера задаёт сборка (.env.android).
  const fixed: string | undefined = import.meta.env.VITE_SERVER_URL;
  if (fixed) return fixed;
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}/ws`;
}

interface ConnectionOptions {
  /** Только профиль (меню, экран профиля, вход): не садиться обратно за стол и не вытеснять другое устройство. */
  profileOnly?: boolean;
  /** Остальные сообщения — столы. */
  onMessage?: (message: ServerMessage, post: (message: ClientMessage) => void) => void;
}

/**
 * Соединение с сервером на время жизни экрана: вход по токену устройства, переподключение
 * при обрыве. Без токена сервер отвечает «вход не выполнен» — тогда входят через сервис (login).
 */
export function useConnection(clone: CloneRules, { profileOnly = false, onMessage }: ConnectionOptions = {}): Connection {
  const [link, setLink] = useState<Link>('connecting');
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [testLogin, setTestLogin] = useState(false);
  const [error, setError] = useState<Connection['error']>(null);
  const [bonus, setBonus] = useState<Connection['bonus']>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const latest = useRef({ clone, onMessage });
  latest.current = { clone, onMessage };

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);

  // Настройку клона поменяли на связи — бот-партнёр на сервере сразу играет по новой.
  // Без связи отправлять нечего: при подключении настройка уходит в hello.
  const sentClone = useRef(clone);
  useEffect(() => {
    if (clone === sentClone.current) return;
    sentClone.current = clone;
    if (account) send({ t: 'clone', clone: [...clone] });
  }, [clone, account, send]);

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
        post({ t: 'hello', clone: [...latest.current.clone], ...(token !== null && { token }), ...(profileOnly && { profileOnly }) });
      };
      socket.onmessage = (event) => {
        if (stopped) return;
        const message = JSON.parse(String(event.data)) as ServerMessage;
        if (message.t === 'welcome' || message.t === 'signed-out') {
          attempt = 0;
          setTestLogin(message.testLogin);
          setLink('open');
        }
        if (message.t === 'welcome') {
          localStorage.setItem(TOKEN_KEY, message.token);
          saveAccount(message.account);
          setAccount(message.account);
          setSignedOut(false);
          if (message.bonus) setBonus({ amount: message.bonus, at: Date.now() });
        } else if (message.t === 'signed-out') {
          forgetProfile();
          setAccount(null);
          setSignedOut(true);
        } else if (message.t === 'account') {
          saveAccount(message.account);
          setAccount(message.account);
        } else if (message.t === 'error') {
          setError({ code: message.code, at: Date.now() });
        } else {
          latest.current.onMessage?.(message, post);
        }
      };
      socket.onclose = (event) => {
        if (stopped) return;
        if (event.code === CLOSE_REPLACED) {
          setLink('replaced');
          return;
        }
        if (event.code === CLOSE_LOGGED_OUT) {
          forgetProfile();
          setAccount(null);
          setSignedOut(true);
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
  }, [profileOnly]);

  return { link, account, signedOut, testLogin, error, bonus, send };
}

/**
 * Событие от сервера (ошибка, бонус) видно несколько секунд с того момента, как пришло:
 * экран, открытый позже на том же соединении, старое событие заново не показывает.
 */
export function useFlash<T extends { at: number }>(event: T | null): T | null {
  const [shown, setShown] = useState<T | null>(null);
  useEffect(() => {
    const left = event ? event.at + FLASH_SHOWN - Date.now() : 0;
    if (left <= 0) return;
    setShown(event);
    const timer = setTimeout(() => setShown(null), left);
    return () => clearTimeout(timer);
  }, [event]);
  return shown;
}
