import { TEST_ACCOUNTS, type LoginProvider } from '@blot/protocol';
import { PlayerError } from './errors';

/** Тестовый вход: credential вида test:1 — один из TEST_ACCOUNTS в выбранном сервисе. */
const TEST_CREDENTIAL = /^test:([a-z0-9-]{1,32})$/i;

export interface VerifiedLogin {
  /** Номер пользователя в сервисе. */
  subject: string;
  /** Имя из сервиса — с ним заводится новый профиль. */
  name: string;
}

/**
 * Проверка входа через сервис. Настоящих сервисов пока нет (им нужен домен): работает только
 * тестовый вход, и только если он включён (на разработке, не на боевом сервере). Проверка
 * асинхронная: настоящему сервису нужно будет сходить за ключами подписи.
 */
export async function verifyLogin(provider: LoginProvider, credential: string, testLogin: boolean): Promise<VerifiedLogin> {
  const test = TEST_CREDENTIAL.exec(credential);
  if (!testLogin || !test) throw new PlayerError('login-failed');
  const id = test[1];
  // Кроме четырёх аккаунтов из окна выбора, тестам нужны и другие — им имя по номеру.
  const known = TEST_ACCOUNTS.find((account) => account.id === id);
  return { subject: `test-${id}`, name: known?.name ?? `Игрок ${id}` };
}
