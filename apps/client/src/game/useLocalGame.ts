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
  type PlayerView,
  type Seat,
} from '@blot/engine';
import { DEFAULT_RULES, chooseAction, type CloneRules } from '@blot/bots';

/** Человек всегда сидит на месте 0 (внизу экрана), партнёр-клон — на месте 2 (вверху). */
export const HUMAN: Seat = 0;
const CLONE: Seat = 2;

// v2: в раздаче появилось решение «объявлять / не объявлять»; старые сохранения не подходят.
const STORAGE_KEY = 'blot.match.v2';

// Отладочные параметры адреса: ?auto — за вас тоже играет бот, ?fast — всё в 6 раз быстрее,
// ?seed=N — одинаковые раздачи и ходы ботов при каждом запуске (без сохранения партии).
const params = new URLSearchParams(window.location.search);
export const AUTO_PLAY = params.has('auto');
const SPEED = params.has('fast') ? 0.15 : 1;
const SEED = params.get('seed');
const rng: () => number = SEED !== null ? createRng(Number(SEED) || 1) : Math.random;
const PERSIST = !AUTO_PLAY && SEED === null;

export const DELAY = {
  bid: 750 * SPEED,
  play: 650 * SPEED,
  /** Решение бота про объявление комбинации. */
  declare: 350 * SPEED,
  trickShow: 900 * SPEED,
  trickCollect: 350 * SPEED,
  /** Все спасовали: реплики видны, затем сразу новая раздача. */
  redeal: 1300 * SPEED,
  /** «Итоги раунда» закрываются сами. */
  result: 4500 * SPEED,
  autoNext: 1500 * SPEED,
};

/** Только что закрытая взятка ещё лежит на столе (show), затем уезжает к взявшему (collect). */
export interface TrickHold {
  index: number;
  stage: 'show' | 'collect';
}

export interface LocalGame {
  match: MatchState;
  view: PlayerView;
  hold: TrickHold | null;
  act: (action: Action) => void;
  nextDeal: () => void;
  newGame: () => void;
}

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
 * Клон играет по настройкам игрока, соперники — по настройкам по умолчанию.
 */
function botAction(match: MatchState, seat: Seat, cloneRules: CloneRules): Action | null {
  const rules = seat === CLONE ? cloneRules : DEFAULT_RULES;
  return chooseAction(getPlayerView(match.deal, seat), rules);
}

/**
 * Партия на устройстве: человек с клоном против двух ботов, сохранение между запусками.
 * Новые настройки клона действуют с его следующего хода.
 */
export function useLocalGame(cloneRules: CloneRules): LocalGame {
  const [match, setMatch] = useState<MatchState>(() => loadMatch() ?? newMatch());
  const [hold, setHold] = useState<TrickHold | null>(null);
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

  // Закрытая взятка: показать, затем убрать.
  useEffect(() => {
    if (!hold) return;
    const timer = setTimeout(
      () => setHold((h) => (h && h.stage === 'show' ? { ...h, stage: 'collect' } : null)),
      hold.stage === 'show' ? DELAY.trickShow : DELAY.trickCollect,
    );
    return () => clearTimeout(timer);
  }, [hold]);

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

  return { match, view, hold, act, nextDeal, newGame };
}
