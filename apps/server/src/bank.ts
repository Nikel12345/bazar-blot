import type { DatabaseSync } from 'node:sqlite';
import { DAILY_BONUS, START_CHIPS } from '@blot/protocol';
import type { Player } from './accounts';
import { PlayerError } from './errors';

/** День ежедневного бонуса — по Еревану: игра армянская, полночь у игроков общая. */
const BONUS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Yerevan',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

type Reason = 'start' | 'daily' | 'stake' | 'win';

/**
 * Фишки профилей. Баланс отдельно не хранится: это сумма журнала (ledger), так что
 * всегда видно, откуда взялась каждая фишка.
 */
export class Bank {
  /** onChange — после ставки и выигрыша, чтобы игрок сразу увидел новый баланс. */
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number,
    private readonly onChange: (player: Player) => void,
  ) {}

  balance(player: Player): number {
    const row = this.db
      .prepare('SELECT COALESCE(SUM(amount), 0) AS balance FROM ledger WHERE account_id = ?')
      .get(player.id) as { balance: number };
    return row.balance;
  }

  /** Стартовые фишки новому профилю. */
  open(player: Player): void {
    this.record(player, START_CHIPS, 'start', null);
  }

  /** Ежедневный бонус, если сегодня его ещё не было (стартовые фишки считаются бонусом этого дня). Возвращает начисленное. */
  dailyBonus(player: Player): number {
    const last = this.db
      .prepare("SELECT MAX(created_at) AS at FROM ledger WHERE account_id = ? AND reason IN ('start', 'daily')")
      .get(player.id) as { at: number | null };
    if (last.at !== null && BONUS_DAY.format(last.at) === BONUS_DAY.format(this.now())) return 0;
    this.record(player, DAILY_BONUS, 'daily', null);
    return DAILY_BONUS;
  }

  /** Ставка с каждого одной операцией: если не хватает хоть у одного, не списывается ни у кого. */
  charge(players: Player[], amount: number, ref: string): void {
    if (players.some((player) => this.balance(player) < amount)) throw new PlayerError('no-chips');
    this.db.exec('BEGIN');
    try {
      for (const player of players) this.record(player, -amount, 'stake', ref);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    for (const player of players) this.onChange(player);
  }

  credit(player: Player, amount: number, ref: string): void {
    this.record(player, amount, 'win', ref);
    this.onChange(player);
  }

  private record(player: Player, amount: number, reason: Reason, ref: string | null): void {
    this.db
      .prepare('INSERT INTO ledger (account_id, amount, reason, ref, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(player.id, amount, reason, ref, this.now());
  }
}
