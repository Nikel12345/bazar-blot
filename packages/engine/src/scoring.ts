import { CAPOT_BALLS, bidBalls, contractMultiplier, type Contract } from './bidding';
import { otherTeam, type Team } from './seats';

export const TOTAL_CARD_POINTS = 162;
export const LAST_TRICK_POINTS = 10;
export const TRICKS_PER_DEAL = 8;

export type Pair = [number, number];

/** Что набрали команды за раздачу (по индексу команды). */
export interface DealTally {
  contract: Contract;
  /** Очки карт во взятках, включая 10 за последнюю взятку. */
  cardPoints: Pair;
  tricksWon: Pair;
  /** Засчитанные комбинации (терз, 50, 100, каре). */
  comboPoints: Pair;
  blotPoints: Pair;
}

/** Из чего сложились балы команды за раздачу (строки окна «Итоги раунда»). */
export interface ScoreLines {
  /** Балы за взятые карты (16 или 25 — если команда забрала все). */
  cards: number;
  /** Заказ × множитель. */
  contract: number;
  combos: number;
  blot: number;
}

export interface DealResult extends DealTally {
  /** Очки карт + комбинации + блот. */
  totalPoints: Pair;
  made: boolean;
  /** Команда, взявшая все 8 взяток. */
  capotTeam: Team | null;
  multiplier: number;
  /** Сколько балов записывается каждой команде. */
  score: Pair;
  /** Разбивка балов по строкам; сумма строк команды равна её score. */
  lines: [ScoreLines, ScoreLines];
}

/**
 * Перевод очков в балы: делим на 10, дробная часть больше половины — вверх, иначе вниз.
 * 123 → 12, 125 → 12, 126 → 13.
 */
export function roundPoints(points: number): number {
  const base = Math.floor(points / 10);
  return points % 10 > 5 ? base + 1 : base;
}

/**
 * Подсчёт раздачи.
 * - Заказ выполнен: заказавшим — их балы + заказ × множитель, защитникам — их балы.
 * - Заказ с контром или реконтром выполнен: заказавшие забирают всё — 16 + все комбинации и блоты
 *   + заказ × множитель, защитникам 0 (зеркально провалу; капут при этом не даёт 25).
 * - Не выполнен: защитникам — 16 + все комбинации и блоты + заказ × множитель, заказавшим — 0.
 * - Команда, взявшая все взятки, получает за карты 25 вместо 16.
 */
export function scoreDeal(tally: DealTally): DealResult {
  const { contract, cardPoints, tricksWon, comboPoints, blotPoints } = tally;
  const declarers = contract.team;
  const defenders = otherTeam(declarers);

  const totalPoints: Pair = [
    cardPoints[0] + comboPoints[0] + blotPoints[0],
    cardPoints[1] + comboPoints[1] + blotPoints[1],
  ];
  const capotTeam: Team | null =
    tricksWon[0] === TRICKS_PER_DEAL ? 0 : tricksWon[1] === TRICKS_PER_DEAL ? 1 : null;
  const multiplier = contractMultiplier(contract);
  const contractBalls = bidBalls(contract.value) * multiplier;

  // Комбинации и блот всегда кратны 10, поэтому их можно делить без округления.
  const cardBalls = (team: Team) => (capotTeam === team ? CAPOT_BALLS : roundPoints(cardPoints[team]));

  const made =
    contract.value === 'capot'
      ? tricksWon[declarers] === TRICKS_PER_DEAL
      : totalPoints[declarers] >= contract.value * 10;

  const none = (): ScoreLines => ({ cards: 0, contract: 0, combos: 0, blot: 0 });
  const lines: [ScoreLines, ScoreLines] = [none(), none()];
  const allCombos = (comboPoints[0] + comboPoints[1]) / 10;
  const allBlots = (blotPoints[0] + blotPoints[1]) / 10;
  if (made && (contract.contra || contract.recontra)) {
    const allCards = contract.value === 'capot' ? CAPOT_BALLS : roundPoints(TOTAL_CARD_POINTS);
    lines[declarers] = { cards: allCards, contract: contractBalls, combos: allCombos, blot: allBlots };
  } else if (made) {
    for (const team of [declarers, defenders]) {
      lines[team] = {
        cards: cardBalls(team),
        contract: team === declarers ? contractBalls : 0,
        combos: comboPoints[team] / 10,
        blot: blotPoints[team] / 10,
      };
    }
  } else {
    const allCards = capotTeam === defenders ? CAPOT_BALLS : roundPoints(TOTAL_CARD_POINTS);
    lines[defenders] = { cards: allCards, contract: contractBalls, combos: allCombos, blot: allBlots };
  }
  const sum = (l: ScoreLines) => l.cards + l.contract + l.combos + l.blot;
  const score: Pair = [sum(lines[0]), sum(lines[1])];

  return { ...tally, totalPoints, made, capotTeam, multiplier, score, lines };
}
