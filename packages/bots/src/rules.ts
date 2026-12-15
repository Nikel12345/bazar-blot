/**
 * Настройка клона — 42 пункта из rules.md («Игрок и клон»), каждый включён («Да») или выключен («Нет»).
 * В формулировках «я» — партнёр бота, «вы/ты» — сам бот.
 * Клон играет с настройками своего игрока, боты-соперники — с настройками по умолчанию.
 */
export type CloneRules = ReadonlySet<number>;

export const RULE_COUNT = 42;

/** По умолчанию всё «Да», кроме п. 17 «Контр не ставить», иначе п. 18 теряет смысл. */
export const DEFAULT_RULES: CloneRules = new Set(
  Array.from({ length: RULE_COUNT }, (_, i) => i + 1).filter((n) => n !== 17),
);

export function rulesFrom(enabled: Iterable<number>): CloneRules {
  return new Set([...enabled].filter((n) => Number.isInteger(n) && n >= 1 && n <= RULE_COUNT));
}
