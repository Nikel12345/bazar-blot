/**
 * Настройка клона: пункты 1–42 — из rules.md («Игрок и клон»), 43–67 — из «Инструкции для программиста»
 * (там же, раздел «Новые пункты клона»). Каждый включён («Да») или выключен («Нет»).
 * В формулировках «я» — партнёр бота, «вы/ты» — сам бот.
 * Клон играет с настройками своего игрока, боты-соперники — по старым пунктам (OPPONENT_RULES).
 */
export type CloneRules = ReadonlySet<number>;

export const RULE_COUNT = 67;
/** С этого пункта начинается новая инструкция. */
export const FIRST_NEW_RULE = 43;

const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Соперники: старые пункты, кроме п. 17 «Контр не ставить», иначе п. 18 теряет смысл. */
export const OPPONENT_RULES: CloneRules = new Set(numbers(1, FIRST_NEW_RULE - 1).filter((n) => n !== 17));

/** Клон по умолчанию: то же и все новые пункты. */
export const DEFAULT_RULES: CloneRules = new Set([...OPPONENT_RULES, ...numbers(FIRST_NEW_RULE, RULE_COUNT)]);

/**
 * Пункт не действует, пока включён любой из перечисленных: при расхождении новая инструкция важнее старой.
 */
export const OVERRIDDEN_BY: Readonly<Record<number, readonly number[]>> = {
  7: [48],
  10: [43],
  12: [44],
  13: [43],
  15: [46],
  16: [46, 15],
  18: [17, 54],
  24: [56],
  36: [63],
  54: [17],
};

/** Пункт включён и не вытеснен другим. */
export function isActive(rules: CloneRules, rule: number): boolean {
  return rules.has(rule) && !(OVERRIDDEN_BY[rule] ?? []).some((other) => rules.has(other));
}

export function rulesFrom(enabled: Iterable<number>): CloneRules {
  return new Set([...enabled].filter((n) => Number.isInteger(n) && n >= 1 && n <= RULE_COUNT));
}
