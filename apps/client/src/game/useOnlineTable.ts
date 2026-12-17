import { useCallback, useRef, useState } from 'react';
import type { CloneRules } from '@blot/bots';
import type { TableMode, TableState } from '@blot/protocol';
import { useConnection, type Connection } from './useConnection';

export interface OnlineTable extends Connection {
  table: TableState | null;
  /** Когда пришло состояние стола (по часам устройства) — от этого момента считается время на ход. */
  receivedAt: number;
  leave: () => void;
}

/**
 * Сетевая игра: пока игрок не за столом, ищет ему стол режима mode.
 * Связь пропала — после переподключения сервер по токену возвращает игрока на его место.
 */
export function useOnlineTable(mode: TableMode, clone: CloneRules): OnlineTable {
  const [state, setState] = useState<{ table: TableState | null; at: number }>({ table: null, at: 0 });
  const leavingRef = useRef(false);
  const connection = useConnection(clone, {
    onMessage: (message, post) => {
      if (message.t !== 'table') return;
      setState({ table: message.table, at: Date.now() });
      if (message.table === null && !leavingRef.current) post({ t: 'find', mode });
    },
  });
  const { send } = connection;

  const leave = useCallback(() => {
    leavingRef.current = true;
    send({ t: 'leave' });
  }, [send]);

  return { ...connection, table: state.table, receivedAt: state.at, leave };
}
