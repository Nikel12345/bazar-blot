import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { GOOGLE_CLIENT_ID, NAME_MAX, TEST_ACCOUNTS, type LoginProvider } from '@blot/protocol';
import { PlayerError } from './errors';

/** Тестовый вход: credential вида test:1 — один из TEST_ACCOUNTS в выбранном сервисе. */
const TEST_CREDENTIAL = /^test:([a-z0-9-]{1,32})$/i;

/** Открытые ключи, которыми Google подписывает вход; jose скачивает их при первом входе и сам обновляет. */
export const GOOGLE_KEYS: JWTVerifyGetKey = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

/** Кому и какой игре выдан токен доступа Google. */
export const GOOGLE_TOKEN_INFO = 'https://oauth2.googleapis.com/tokeninfo';
/** Имя пользователя по токену доступа. */
export const GOOGLE_USER_INFO = 'https://openidconnect.googleapis.com/v1/userinfo';
/** Сколько ждать ответа Google. */
const GOOGLE_TIMEOUT = 10_000;

export interface VerifiedLogin {
  /** Номер пользователя в сервисе. */
  subject: string;
  /** Имя из сервиса — с ним заводится новый профиль. */
  name: string;
}

export interface LoginOptions {
  /** Принимать тестовый вход (на разработке). */
  testLogin: boolean;
  /** Ключи подписи Google; в тестах — свои. */
  googleKeys: JWTVerifyGetKey;
  /** Запросы к Google; в тестах — подставной Google. */
  googleFetch: typeof fetch;
}

/** Проверка входа через сервис. Настоящий пока только Google; Telegram — лишь тестовый вход. */
export async function verifyLogin(provider: LoginProvider, credential: string, options: LoginOptions): Promise<VerifiedLogin> {
  const test = TEST_CREDENTIAL.exec(credential);
  if (test) {
    if (!options.testLogin) throw new PlayerError('login-failed');
    const id = test[1];
    // Кроме четырёх аккаунтов из окна выбора, тестам нужны и другие — им имя по номеру.
    const known = TEST_ACCOUNTS.find((account) => account.id === id);
    return { subject: `test-${id}`, name: known?.name ?? `Игрок ${id}` };
  }
  if (provider !== 'google') throw new PlayerError('login-failed');
  // ID-токен (три части через точку) приходит от входа Google на Android, токен доступа — с сайта.
  return credential.split('.').length === 3
    ? verifyGoogleIdToken(credential, options.googleKeys)
    : verifyGoogleAccess(credential, options.googleFetch);
}

/** ID-токен Google (JWT) с подписью Google, выданный именно этой игре и ещё не истёкший. */
async function verifyGoogleIdToken(token: string, keys: JWTVerifyGetKey): Promise<VerifiedLogin> {
  let claims: JWTPayload;
  try {
    ({ payload: claims } = await jwtVerify(token, keys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: GOOGLE_CLIENT_ID,
      algorithms: ['RS256'],
    }));
  } catch (error) {
    // Негодный токен — обычный отказ; а вот недоступные ключи Google надо видеть в журнале сервера.
    if (!(error instanceof errors.JOSEError) || error instanceof errors.JWKSTimeout) console.error(error);
    throw new PlayerError('login-failed');
  }
  if (!claims.sub) throw new PlayerError('login-failed');
  return { subject: claims.sub, name: googleName(claims) };
}

/**
 * Токен доступа Google: сам токен ничего не говорит, поэтому спрашиваем Google, кому и какой игре
 * он выдан. Токен другой игры не годится — иначе она могла бы войти здесь за своего пользователя.
 */
async function verifyGoogleAccess(token: string, googleFetch: typeof fetch): Promise<VerifiedLogin> {
  const info = await askGoogle(googleFetch, `${GOOGLE_TOKEN_INFO}?access_token=${encodeURIComponent(token)}`);
  if (info?.aud !== GOOGLE_CLIENT_ID || typeof info.sub !== 'string' || info.sub === '') {
    throw new PlayerError('login-failed');
  }
  const user = await askGoogle(googleFetch, GOOGLE_USER_INFO, { headers: { Authorization: `Bearer ${token}` } });
  if (user?.sub !== info.sub) throw new PlayerError('login-failed');
  return { subject: info.sub, name: googleName(user) };
}

/** Ответ Google; null — Google токен не принял. Если Google недоступен, это видно в журнале сервера. */
async function askGoogle(googleFetch: typeof fetch, url: string, init: RequestInit = {}): Promise<Record<string, unknown> | null> {
  try {
    const response = await googleFetch(url, { ...init, signal: AbortSignal.timeout(GOOGLE_TIMEOUT) });
    if (response.status >= 500) console.error(`Google ответил ${response.status} на ${url.split('?')[0]}`);
    return response.ok ? ((await response.json()) as Record<string, unknown>) : null;
  } catch (error) {
    console.error(error);
    throw new PlayerError('login-failed');
  }
}

/** Имя нового профиля: полное имя из Google, если влезает, иначе только имя, иначе начало почты. */
function googleName(claims: Record<string, unknown>): string {
  const variants = [claims.name, claims.given_name, String(claims.email ?? '').split('@')[0]]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter((value) => value !== '');
  return variants.find((value) => value.length <= NAME_MAX) ?? variants[0]?.slice(0, NAME_MAX) ?? 'Игрок';
}
