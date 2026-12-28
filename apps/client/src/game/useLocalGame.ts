import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyMatchAction,
  createDeck,
  createMatch,
  createRng,
  getPlayerView,
  isDealOver,
  mustDecideDeclaration,
  shuffle,
  startNextDeal,
  type Action,
  type MatchState,
  type Seat,
} from '@blot/engine';
import { OPPONENT_RULES, chooseAction, type CloneRules } from '@blot/bots';
import { DELAY, HUMAN, useTrickHold, type Game } from './game';

/** Партнёр-клон сидит напротив вас, на месте 2 (вверху). */
const CLONE: Seat = 2;

// v2: в раздаче появилось решение «объявлять / не объявлять»; старые сохранения не подходят.
const STORAGE_KEY = 'blot.match.v2';

// Отладочные параметры адреса: ?auto — за вас тоже играет бот,
// ?seed=N — одинаковые раздачи и ходы ботов при каждом запуске (без сохранения партии).
const params = new URLSearchParams(window.location.search);
export const AUTO_PLAY = params.has('auto');
const SEED = params.get('seed');
const rng: () => number = SEED !== null ? createRng(Number(SEED) || 1) : Math.random;
const PERSIST = !AUTO_PLAY && SEED === null;

function newMatch(): MatchState {
  const firstDealer = Math.floor(rng() * 4) as Seat;
  return createMatch(shuffle(createDeck(), rng), { firstDealer });
}

function loadMatch(): MatchState | null {
  if (!PERSIST) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as MatchState;
    if (saved?.deal?.hands && Array.isArray(saved.deal.declared) && Array.isArray(saved.scores)) return saved;
  } catch {
    // повреждённое сохранение — начинаем заново
  }
  return null;
}

/** Индекс взятки, которую закрыло это действие, или null. */
function completedTrick(prev: MatchState, next: MatchState): number | null {
  if (prev.deal.phase !== 'playing') return null;
  const index = prev.deal.tricks.length - 1;
  return next.deal.tricks[index]?.winner != null ? index : null;
}

/**
 * Ход бота на месте `seat`. Бот видит только то, что видел бы игрок за этим местом.
 * Клон играет по настройкам игрока, соперники — по старым пунктам из rules.md.
 */
function botAction(match: MatchState, seat: Seat, cloneRules: CloneRules): Action | null {
  const rules = seat === CLONE ? cloneRules : OPPONENT_RULES;
  return chooseAction(getPlayerView(match.deal, seat), rules);
}

/**
 * Партия на устройстве: человек с клоном против двух ботов, сохранение между запусками.
 * Новые настройки клона действуют с его следующего хода.
 */
export function useLocalGame(cloneRules: CloneRules): Game {
  const [match, setMatch] = useState<MatchState>(() => loadMatch() ?? newMatch());
  const [hold, setHold] = useTrickHold();
  const matchRef = useRef(match);
  matchRef.current = match;
  const cloneRulesRef = useRef(cloneRules);
  cloneRulesRef.current = cloneRules;

  const view = useMemo(() => getPlayerView(match.deal, HUMAN), [match.deal]);

  const apply = useCallback((action: Action) => {
    const prev = matchRef.current;
    let next: MatchState;
    try {
      next = applyMatchAction(prev, action);
    } catch (error) {
      console.warn('Действие отклонено:', error);
      return;
    }
    matchRef.current = next;
    setMatch(next);
    const closed = completedTrick(prev, next);
    if (closed !== null) setHold({ index: closed, stage: 'show' });
  }, []);

  const nextDeal = useCallback(() => {
    const current = matchRef.current;
    if (!isDealOver(current) || current.winner !== null) return;
    const next = startNextDeal(current, shuffle(createDeck(), rng));
    matchRef.current = next;
    setMatch(next);
    setHold(null);
  }, []);

  const newGame = useCallback(() => {
    const next = newMatch();
    matchRef.current = next;
    setMatch(next);
    setHold(null);
  }, []);

  const act = useCallback(
    (action: Action) => {
      if (action.seat !== HUMAN) return;
      if (action.type === 'play' && hold) return;
      apply(action);
    },
    [apply, hold],
  );

  // Сохранение партии.
  useEffect(() => {
    if (PERSIST) localStorage.setItem(STORAGE_KEY, JSON.stringify(match));
  }, [match]);

  // Ход бота.
  useEffect(() => {
    if (hold || match.winner !== null) return;
    const { phase, turn } = match.deal;
    if (turn === null || (phase !== 'bidding' && phase !== 'playing')) return;
    if (turn === HUMAN && !AUTO_PLAY) return;
    const delay = phase === 'bidding' ? DELAY.bid : mustDecideDeclaration(match.deal, turn) ? DELAY.declare : DELAY.play;
    const timer = setTimeout(() => {
      const action = botAction(matchRef.current, turn, cloneRulesRef.current);
      if (action) apply(action);
    }, delay);
    return () => clearTimeout(timer);
  }, [match, hold, apply]);

  // Все спасовали — пересдача; в режиме ?auto раздачи и матчи идут сами.
  useEffect(() => {
    const phase = match.deal.phase;
    if (phase === 'redeal') {
      const timer = setTimeout(nextDeal, DELAY.redeal);
      return () => clearTimeout(timer);
    }
    if (AUTO_PLAY && phase === 'finished' && !hold) {
      const timer = setTimeout(match.winner === null ? nextDeal : newGame, DELAY.autoNext);
      return () => clearTimeout(timer);
    }
  }, [match, hold, nextDeal, newGame]);

  return {
    view,
    scores: match.scores,
    target: match.target,
    dealNumber: match.dealNumber,
    winner: match.winner,
    hold,
    act,
    nextDeal,
    newGame,
  };
}
