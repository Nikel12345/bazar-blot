import { DatabaseSync } from 'node:sqlite';

/**
 * Шаги устройства базы по порядку. Номер выполненного шага хранится в самой базе (user_version),
 * так что новый шаг дописывается в конец, а старые не меняются.
 */
const MIGRATIONS = [
  `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  -- Устройства, где выполнен вход: по токену сессии игрок попадает в свой профиль. Хранится хеш токена.
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    created_at INTEGER NOT NULL
  );
  -- Входы через сервисы: provider — google, telegram; subject — номер пользователя в этом сервисе.
  CREATE TABLE logins (
    provider TEXT NOT NULL,
    subject TEXT NOT NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (provider, subject)
  );
  CREATE INDEX logins_account ON logins(account_id);
  `,
  `
  -- Журнал фишек: баланс профиля — сумма его записей. reason: start, daily, stake, win; ref — партия.
  CREATE TABLE ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    ref TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX ledger_account ON ledger(account_id, reason);
  -- Профили, заведённые до появления фишек, получают стартовые.
  INSERT INTO ledger (account_id, amount, reason, created_at) SELECT id, 1000, 'start', created_at FROM accounts;
  `,
];

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const { user_version: done } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let step = done; step < MIGRATIONS.length; step++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[step]);
      db.exec(`PRAGMA user_version = ${step + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return db;
}
