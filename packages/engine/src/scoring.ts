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

export interface DealResult extends DealTally {
  /** Очки карт + комбинации + блот. */
  totalPoints: Pair;
  made: boolean;
  /** Команда, взявшая все 8 взяток. */
  capotTeam: Team | null;
  multiplier: number;
  /** Сколько балов записывается каждой команде. */
  score: Pair;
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
  const bonusBalls = (team: Team) => (comboPoints[team] + blotPoints[team]) / 10;

  const made =
    contract.value === 'capot'
      ? tricksWon[declarers] === TRICKS_PER_DEAL
      : totalPoints[declarers] >= contract.value * 10;

  const score: Pair = [0, 0];
  if (made) {
    score[declarers] = cardBalls(declarers) + bonusBalls(declarers) + contractBalls;
    score[defenders] = cardBalls(defenders) + bonusBalls(defenders);
  } else {
    const allCards = capotTeam === defenders ? CAPOT_BALLS : roundPoints(TOTAL_CARD_POINTS);
    score[defenders] = allCards + bonusBalls(0) + bonusBalls(1) + contractBalls;
  }

  return { ...tally, totalPoints, made, capotTeam, multiplier, score };
}
