import { useEffect, useState } from 'react';
import type { Action, Pair, PlayerView, Seat, Team } from '@blot/engine';

/** Вы всегда на месте 0, внизу экрана. В сетевой игре для этого стол поворачивается (rotate.ts). */
export const HUMAN: Seat = 0;

// Отладочный параметр адреса ?fast — всё в 6 раз быстрее.
const SPEED = new URLSearchParams(window.location.search).has('fast') ? 0.15 : 1;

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

/** Партия глазами игрока — с ботами на устройстве или по сети. Экран рисуется только из этого. */
export interface Game {
  /** Вы на месте 0, ваша команда — 0. */
  view: PlayerView;
  scores: Pair;
  target: number;
  dealNumber: number;
  winner: Team | null;
  hold: TrickHold | null;
  /** Сетевая игра: фишки, выигранные (+) или потерянные (−) за партию; null — партия не окончена. */
  chips?: number | null;
  act: (action: Action) => void;
  /** После итогов раунда. В сетевой игре следующую раздачу начинает сервер. */
  nextDeal: () => void;
  newGame: () => void;
}

/** Показ закрытой взятки: setHold({ index, stage: 'show' }), дальше она уберётся сама. */
export function useTrickHold() {
  const [hold, setHold] = useState<TrickHold | null>(null);
  useEffect(() => {
    if (!hold) return;
    const timer = setTimeout(
      () => setHold((h) => (h && h.stage === 'show' ? { ...h, stage: 'collect' } : null)),
      hold.stage === 'show' ? DELAY.trickShow : DELAY.trickCollect,
    );
    return () => clearTimeout(timer);
  }, [hold]);
  return [hold, setHold] as const;
}
