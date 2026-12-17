import type { ReactNode } from 'react';
import { SEATS, type Seat } from '@blot/engine';
import type { SeatInfo, TableMode, TableState } from '@blot/protocol';
import { HUMAN } from '../game/game';
import { shiftBySeat } from '../game/rotate';
import { POSITION } from '../game/viewHelpers';
import { useI18n } from '../i18n/I18nProvider';
import { Avatar, TableFelt } from './Table';

interface LobbyScreenProps {
  mode: TableMode;
  /** null — стол ещё не найден, видно только ваше место. */
  table: TableState | null;
  /** Середина стола: что происходит и кнопки. */
  children: ReactNode;
}

/** Ожидание за сетевым столом: места вокруг стола (вы внизу), в середине — состояние и кнопки. */
export function LobbyScreen({ mode, table, children }: LobbyScreenProps) {
  const { m } = useI18n();
  const seats = table ? shiftBySeat(table.seats, table.seat) : [null, null, null, null];
  return (
    <div className="app">
      <div className="stage">
        <TableFelt />
        {SEATS.map((seat) => (
          <LobbySeat
            key={seat}
            seat={seat}
            info={seats[seat]}
            botName={m.online.bots[((seat + (table?.seat ?? 0)) % 4) as Seat]}
          />
        ))}
        <div className="lobby-center">
          <h2>{m.online.modes[mode]}</h2>
          {mode === 'duel' && <p className="lobby-note">{m.online.duelNote}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

function LobbySeat({ seat, info, botName }: { seat: Seat; info: SeatInfo | null; botName: string }) {
  const { m } = useI18n();
  let name: string | null = null;
  let note: string | null = null;
  if (seat === HUMAN) name = m.seats[HUMAN];
  else if (info?.kind === 'human') {
    name = info.name;
    if (!info.online) note = m.online.offline;
  } else if (info?.kind === 'bot') {
    name = botName;
    note = m.online.bot;
  }

  return (
    <div className={`seat ${POSITION[seat]} ${info?.kind === 'human' && !info.online ? 'offline' : ''}`}>
      <div className="avatar-wrap">
        {name === null ? <div className="avatar empty">?</div> : <Avatar seat={seat} name={name} />}
      </div>
      <div className={`plate ${name === null ? 'empty' : ''}`}>
        <span className="plate-name">{name ?? m.online.free}</span>
        {note && <span className="plate-status">{note}</span>}
      </div>
    </div>
  );
}
