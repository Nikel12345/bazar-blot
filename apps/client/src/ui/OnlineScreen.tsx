import { useEffect, useState, type ReactNode } from 'react';
import type { Seat } from '@blot/engine';
import { DAILY_BONUS, STAKE, type ClientMessage, type GameState, type TableMode, type TableState } from '@blot/protocol';
import { useCloneSettings } from '../game/cloneSettings';
import { shiftBySeat } from '../game/rotate';
import { useFlash } from '../game/useConnection';
import { useOnlineGame } from '../game/useOnlineGame';
import { useOnlineTable } from '../game/useOnlineTable';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import type { Messages } from '../i18n/locales';
import { GameScreen } from './GameScreen';
import { LobbyScreen } from './LobbyScreen';

/** Сколько людей нужно, чтобы партия началась сама. */
const PLAYERS: Record<TableMode, number> = { team: 4, duel: 2 };

interface OnlineScreenProps {
  mode: TableMode;
  onExit: () => void;
  onSignedOut: () => void;
}

/** Сетевая игра: лобби, пока собираются игроки, потом партия. */
export function OnlineScreen({ mode, onExit, onSignedOut }: OnlineScreenProps) {
  const { m } = useI18n();
  const { rules } = useCloneSettings();
  const online = useOnlineTable(mode, rules);
  const { table } = online;
  const error = useFlash(online.error)?.code;
  const bonus = useFlash(online.bonus);
  // Фишек меньше ставки: сервер не сажает за стол, искать дальше бессмысленно.
  const noChips = online.error?.code === 'no-chips' && !table;
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    if (online.signedOut) onSignedOut();
  }, [online.signedOut, onSignedOut]);

  const leave = () => {
    online.leave();
    onExit();
  };

  const notices = (
    <>
      {online.link === 'lost' && <div className="notice">{m.online.lost}</div>}
      {bonus && <div className="notice">{format(m.money.bonus, { n: bonus.amount })}</div>}
      {error && <div className="notice error">{m.online.errors[error]}</div>}
    </>
  );

  if (online.link === 'replaced') {
    return (
      <LobbyScreen mode={mode} table={null}>
        <p className="lobby-status">{m.online.replaced}</p>
        <div className="lobby-actions">
          <button className="btn-dark" onClick={onExit}>
            {m.online.leave}
          </button>
        </div>
      </LobbyScreen>
    );
  }

  if (table?.game && table.status !== 'lobby') {
    return (
      <OnlineGame
        table={table}
        game={table.game}
        receivedAt={online.receivedAt}
        send={online.send}
        onMainMenu={() => (table.status === 'playing' ? setConfirmLeave(true) : leave())}
      >
        {notices}
        {confirmLeave && <LeaveDialog onLeave={leave} onStay={() => setConfirmLeave(false)} />}
      </OnlineGame>
    );
  }

  const tableMode = table?.mode ?? mode;
  const players = table?.seats.filter((s) => s?.kind === 'human').length ?? 0;
  let status = m.online.searching;
  if (online.link === 'connecting') status = m.online.connecting;
  else if (online.link === 'lost') status = m.online.lost;
  else if (noChips) status = format(m.money.noChips, { stake: STAKE, bonus: DAILY_BONUS });
  else if (table) status = format(m.online.waiting, { n: players, total: PLAYERS[tableMode] });

  return (
    <LobbyScreen mode={tableMode} table={table}>
      {table && online.account && (
        <p className="lobby-note">{format(m.money.stake, { stake: table.stake, balance: online.account.balance })}</p>
      )}
      <p className="lobby-status">{status}</p>
      <div className="lobby-actions">
        {table && table.host === table.seat && online.link === 'open' && (
          <button className="btn-declare" onClick={() => online.send({ t: 'start' })}>
            {m.online.start}
          </button>
        )}
        <button className="btn-dark" onClick={leave}>
          {m.online.leave}
        </button>
      </div>
      {error && !noChips && <p className="lobby-error">{m.online.errors[error]}</p>}
    </LobbyScreen>
  );
}

/** Имена по местам с вашей стороны стола: вы — «Вы», боты — по своему месту за столом. */
function seatNames(table: TableState, m: Messages): string[] {
  const names = table.seats.map((info, seat) => (info?.kind === 'human' ? info.name : m.online.bots[seat as Seat]));
  const turned = shiftBySeat(names, table.seat);
  turned[0] = m.seats[0];
  return turned;
}

interface OnlineGameProps {
  table: TableState;
  game: GameState;
  receivedAt: number;
  send: (message: ClientMessage) => void;
  onMainMenu: () => void;
  children: ReactNode;
}

function OnlineGame({ table, game, receivedAt, send, onMainMenu, children }: OnlineGameProps) {
  const { m } = useI18n();
  const screenGame = useOnlineGame(game, table.seat, table.mode, send);
  const offline = shiftBySeat(
    table.seats.map((info) => info?.kind === 'human' && !info.online),
    table.seat,
  );
  return (
    <GameScreen
      game={screenGame}
      names={seatNames(table, m)}
      offline={offline}
      turnDeadline={game.turnTimeLeft === null ? null : receivedAt + game.turnTimeLeft}
      onMainMenu={onMainMenu}
    >
      {children}
    </GameScreen>
  );
}

function LeaveDialog({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  const { m } = useI18n();
  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-label={m.online.leaveTitle}>
        <h2>{m.online.leaveTitle}</h2>
        <p>{m.online.leaveNote}</p>
        <div className="lobby-actions">
          <button className="btn-dark" onClick={onLeave}>
            {m.online.leave}
          </button>
          <button className="btn-declare" onClick={onStay} autoFocus>
            {m.online.stay}
          </button>
        </div>
      </div>
    </div>
  );
}
