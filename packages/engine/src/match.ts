import type { Card } from './cards';
import { IllegalActionError, applyAction, createDeal, type Action, type DealState } from './deal';
import type { DealResult, Pair } from './scoring';
import { nextSeat, type Seat, type Team } from './seats';

export const DEFAULT_TARGET = 151;

export interface MatchOptions {
  /** До скольких балов играем (по умолчанию 151). */
  target?: number;
  firstDealer?: Seat;
}

export interface DealRecord {
  dealNumber: number;
  dealer: Seat;
  /** Все спасовали — раздача пересдана без очков. */
  redeal: boolean;
  result: DealResult | null;
  scoresAfter: Pair;
}

export interface MatchState {
  target: number;
  scores: Pair;
  dealNumber: number;
  deal: DealState;
  history: DealRecord[];
  winner: Team | null;
}

/** Побеждает команда с большим счётом, если хоть одна дошла до цели; при равенстве — играем дальше. */
export function matchWinner(scores: Pair, target: number): Team | null {
  if (Math.max(scores[0], scores[1]) < target || scores[0] === scores[1]) return null;
  return scores[0] > scores[1] ? 0 : 1;
}

export function createMatch(deck: readonly Card[], options: MatchOptions = {}): MatchState {
  const dealer = options.firstDealer ?? 0;
  return {
    target: options.target ?? DEFAULT_TARGET,
    scores: [0, 0],
    dealNumber: 1,
    deal: createDeal(dealer, deck),
    history: [],
    winner: null,
  };
}

export function isDealOver(match: MatchState): boolean {
  return match.deal.phase === 'finished' || match.deal.phase === 'redeal';
}

/** Действие игрока; по окончании раздачи счёт обновляется сам. */
export function applyMatchAction(match: MatchState, action: Action): MatchState {
  if (match.winner !== null) throw new IllegalActionError('Матч уже окончен');
  const deal = applyAction(match.deal, action);
  const next: MatchState = { ...match, deal };

  if (deal.phase === 'finished' && deal.result) {
    const scores: Pair = [match.scores[0] + deal.result.score[0], match.scores[1] + deal.result.score[1]];
    next.scores = scores;
    next.history = [
      ...match.history,
      { dealNumber: match.dealNumber, dealer: deal.dealer, redeal: false, result: deal.result, scoresAfter: scores },
    ];
    next.winner = matchWinner(scores, match.target);
  } else if (deal.phase === 'redeal') {
    next.history = [
      ...match.history,
      { dealNumber: match.dealNumber, dealer: deal.dealer, redeal: true, result: null, scoresAfter: match.scores },
    ];
  }
  return next;
}

/** Следующая раздача: сдача переходит к следующему игроку. */
export function startNextDeal(match: MatchState, deck: readonly Card[]): MatchState {
  if (match.winner !== null) throw new IllegalActionError('Матч уже окончен');
  if (!isDealOver(match)) throw new IllegalActionError('Текущая раздача ещё не закончена');
  return {
    ...match,
    dealNumber: match.dealNumber + 1,
    deal: createDeal(nextSeat(match.deal.dealer), deck),
  };
}
