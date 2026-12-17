import { useCallback, useMemo, useState } from 'react';
import type { Action, PlayerView } from '@blot/engine';
import type { ClientMessage, GameState, Move, TableMode } from '@blot/protocol';
import { useTrickHold, type Game } from './game';
import { rotateView, shiftPair, shiftTeam } from './rotate';

/** Индекс взятки, которая закрылась между этими видами стола, или null. */
function closedTrick(prev: PlayerView, next: PlayerView): number | null {
  if (prev.phase !== 'playing') return null;
  const index = prev.tricks.length - 1;
  return prev.tricks[index]?.winner == null && next.tricks[index]?.winner != null ? index : null;
}

function withoutSeat({ seat: _, ...move }: Action): Move {
  return move as Move;
}

/**
 * Сетевая партия для экрана: вид стола с сервера, повёрнутый так, что вы внизу.
 * Ходы уходят на сервер; следующую раздачу начинает сервер.
 */
export function useOnlineGame(
  state: GameState,
  seat: number,
  mode: TableMode,
  send: (message: ClientMessage) => void,
): Game {
  const view = useMemo(() => rotateView(state.view), [state.view]);
  const [hold, setHold] = useTrickHold();

  // Новое состояние стола: если закрылась взятка, сначала показать её, как в игре с ботами.
  const [seen, setSeen] = useState(view);
  if (seen !== view) {
    setSeen(view);
    const closed = closedTrick(seen, view);
    if (closed !== null) setHold({ index: closed, stage: 'show' });
  }

  const act = useCallback(
    (action: Action) => {
      if (action.type === 'play' && hold) return;
      send({ t: 'move', move: withoutSeat(action) });
    },
    [send, hold],
  );
  const nextDeal = useCallback(() => {}, []);
  const newGame = useCallback(() => send({ t: 'find', mode }), [send, mode]);

  return {
    view,
    scores: shiftPair(state.scores, seat),
    target: state.target,
    dealNumber: state.dealNumber,
    winner: state.winner === null ? null : shiftTeam(state.winner, seat),
    hold,
    chips: state.chips,
    act,
    nextDeal,
    newGame,
  };
}
