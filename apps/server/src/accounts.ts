import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_RULES, type CloneRules } from '@blot/bots';
import type { AccountInfo, LoginProvider } from '@blot/protocol';

/**
 * Игрок за столом — это профиль (аккаунт) из базы. Баланс потом привяжется к нему же.
 * clone живёт только в памяти: игра присылает настройку клона при каждом подключении и когда её меняют.
 */
export interface Player {
  id: string;
  name: string;
  /** По этой настройке играет бот в паре с игроком и бот вместо него, если он отключился. */
  clone: CloneRules;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/**
 * Профили, сессии устройств и входы через сервисы. Профиль заводится при первом входе через сервис,
 * дальше устройство попадает в него по токену сессии.
 */
export class Accounts {
  /** Один объект на профиль: столы сравнивают и показывают игроков по нему. */
  private readonly players = new Map<string, Player>();

  constructor(private readonly db: DatabaseSync) {}

  /** Профиль по токену устройства; null — токен недействителен (вышли из профиля или его не было). */
  byToken(token: string): Player | null {
    const session = this.db.prepare('SELECT account_id FROM sessions WHERE token_hash = ?').get(hashToken(token)) as
      | { account_id: string }
      | undefined;
    return session ? this.player(session.account_id) : null;
  }

  /**
   * Вход через сервис: в профиль с этим входом, а если вход новый — в новый профиль с именем из сервиса
   * (created — профиль только что заведён).
   */
  signIn(provider: LoginProvider, subject: string, name: string): { player: Player; token: string; created: boolean } {
    const now = Date.now();
    let id = this.ownerOf(provider, subject);
    const created = id === null;
    if (id === null) {
      id = randomUUID();
      this.db.prepare('INSERT INTO accounts (id, name, created_at) VALUES (?, ?, ?)').run(id, name, now);
      this.db
        .prepare('INSERT INTO logins (provider, subject, account_id, created_at) VALUES (?, ?, ?, ?)')
        .run(provider, subject, id, now);
    }
    const token = randomBytes(24).toString('base64url');
    this.db.prepare('INSERT INTO sessions (token_hash, account_id, created_at) VALUES (?, ?, ?)').run(hashToken(token), id, now);
    return { player: this.player(id)!, token, created };
  }

  player(id: string): Player | null {
    const known = this.players.get(id);
    if (known) return known;
    const row = this.db.prepare('SELECT name FROM accounts WHERE id = ?').get(id) as { name: string } | undefined;
    if (!row) return null;
    const player = { id, name: row.name, clone: DEFAULT_RULES };
    this.players.set(id, player);
    return player;
  }

  /** Профиль для игрока; фишки добавляет Bank. */
  info(player: Player): Omit<AccountInfo, 'balance'> {
    const rows = this.db
      .prepare('SELECT DISTINCT provider FROM logins WHERE account_id = ? ORDER BY provider')
      .all(player.id) as { provider: LoginProvider }[];
    return { name: player.name, logins: rows.map((row) => row.provider) };
  }

  rename(player: Player, name: string): void {
    this.db.prepare('UPDATE accounts SET name = ? WHERE id = ?').run(name, player.id);
    player.name = name;
  }

  /** Привязать к профилю ещё один вход. false — этот вход уже привязан к другому профилю. */
  link(player: Player, provider: LoginProvider, subject: string): boolean {
    const owner = this.ownerOf(provider, subject);
    if (owner !== null) return owner === player.id;
    this.db
      .prepare('INSERT INTO logins (provider, subject, account_id, created_at) VALUES (?, ?, ?, ?)')
      .run(provider, subject, player.id, Date.now());
    return true;
  }

  private ownerOf(provider: LoginProvider, subject: string): string | null {
    const row = this.db.prepare('SELECT account_id FROM logins WHERE provider = ? AND subject = ?').get(provider, subject) as
      | { account_id: string }
      | undefined;
    return row?.account_id ?? null;
  }

  /** Выход на устройстве: его токен больше не действует. */
  logout(token: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
}
