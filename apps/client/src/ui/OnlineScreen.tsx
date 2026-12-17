import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Seat } from '@blot/engine';
import { NAME_MAX, type ClientMessage, type ErrorCode, type GameState, type TableMode, type TableState } from '@blot/protocol';
import { useCloneSettings } from '../game/cloneSettings';
import { shiftBySeat } from '../game/rotate';
import { useOnlineGame } from '../game/useOnlineGame';
import { useOnlineTable, type OnlineTable } from '../game/useOnlineTable';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import type { Messages } from '../i18n/locales';
import { GameScreen } from './GameScreen';
import { LobbyScreen } from './LobbyScreen';

const NAME_KEY = 'blot.online.name';
/** Сколько людей нужно, чтобы партия началась сама. */
const PLAYERS: Record<TableMode, number> = { team: 4, duel: 2 };
const ERROR_SHOWN = 3000;

interface OnlineScreenProps {
  mode: TableMode;
  onExit: () => void;
}

/** Сетевая игра: в первый раз спрашивает имя, дальше — лобби и партия. */
export function OnlineScreen({ mode, onExit }: OnlineScreenProps) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY));
  if (name) return <OnlineSession mode={mode} name={name} onExit={onExit} />;
  return (
    <LobbyScreen mode={mode} table={null}>
      <NameForm
        onSubmit={(value) => {
          localStorage.setItem(NAME_KEY, value);
          setName(value);
        }}
        onBack={onExit}
      />
    </LobbyScreen>
  );
}

function NameForm({ onSubmit, onBack }: { onSubmit: (name: string) => void; onBack: () => void }) {
  const { m } = useI18n();
  const [value, setValue] = useState('');
  const name = value.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name) onSubmit(name);
  };
  return (
    <form className="lobby-form" onSubmit={submit}>
      <label htmlFor="player-name">{m.online.nameTitle}</label>
      <input
        id="player-name"
        value={value}
        maxLength={NAME_MAX}
        placeholder={m.online.namePlaceholder}
        autoComplete="nickname"
        autoFocus
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="lobby-actions">
        <button className="btn-declare" disabled={!name}>
          {m.online.play}
        </button>
        <button type="button" className="btn-dark" onClick={onBack}>
          {m.online.back}
        </button>
      </div>
    </form>
  );
}

/** Ошибка от сервера видна несколько секунд. */
function useShownError(error: OnlineTable['error']): ErrorCode | null {
  const [shown, setShown] = useState<ErrorCode | null>(null);
  useEffect(() => {
    if (!error) return;
    setShown(error.code);
    const timer = setTimeout(() => setShown(null), ERROR_SHOWN);
    return () => clearTimeout(timer);
  }, [error]);
  return shown;
}

function OnlineSession({ mode, name, onExit }: OnlineScreenProps & { name: string }) {
  const { m } = useI18n();
  const { rules } = useCloneSettings();
  const online = useOnlineTable(mode, name, rules);
  const error = useShownError(online.error);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const { table } = online;

  const leave = () => {
    online.leave();
    onExit();
  };

  const notices = (
    <>
      {online.link === 'lost' && <div className="notice">{m.online.lost}</div>}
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
  else if (table) status = format(m.online.waiting, { n: players, total: PLAYERS[tableMode] });

  return (
    <LobbyScreen mode={tableMode} table={table}>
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
      {error && <p className="lobby-error">{m.online.errors[error]}</p>}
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
