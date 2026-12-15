import { useCallback, useState } from 'react';
import type { PlayerView } from '@blot/engine';
import { bidLabel, doublingSuffix } from '../game/labels';
import type { CloneSettings } from '../game/cloneSettings';
import { HUMAN, type LocalGame } from '../game/useLocalGame';
import { displayedTrick, tricksByTeam } from '../game/viewHelpers';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { ActionPanel } from './ActionPanel';
import { CloneSettingsPanel } from './CloneSettings';
import { Hand } from './Hand';
import { DealResultModal, MatchOverModal, Menu } from './Modals';
import { CombosBanner, SeatPanel, TableFelt, TrickArea } from './Table';

export function GameScreen({ game, clone }: { game: LocalGame; clone: CloneSettings }) {
  const { m } = useI18n();
  const { match, view, hold, act, nextDeal, newGame } = game;
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [matchOverOpen, setMatchOverOpen] = useState(false);
  const { trick, index: trickIndex } = displayedTrick(view, hold);
  const myTurnToPlay = view.phase === 'playing' && view.turn === HUMAN && !hold;

  const startNewGame = () => {
    setMenuOpen(false);
    setMatchOverOpen(false);
    newGame();
  };

  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const showResult = view.phase === 'finished' && !hold && view.result !== null && !matchOverOpen;
  const matchOver = match.winner !== null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="scoreboard" aria-label={format(m.topbar.scoreAria, { we: match.scores[0], they: match.scores[1] })}>
          <div className="score-col we">
            <span className="score-label">{m.teams[0]}</span>
            <span className="score-value">{match.scores[0]}</span>
          </div>
          <div className="score-col they">
            <span className="score-label">{m.teams[1]}</span>
            <span className="score-value">{match.scores[1]}</span>
          </div>
        </div>
        <div className="meta">
          <span>{format(m.topbar.target, { target: match.target })}</span>
          <span>{format(m.topbar.deal, { n: match.dealNumber })}</span>
        </div>
        <div className="top-actions">
          <button
            className="icon-btn small"
            aria-label={m.clone.title}
            title={m.clone.title}
            onClick={() => setSettingsOpen(true)}
          >
            <SettingsIcon />
          </button>
          <button className="icon-btn" aria-label={m.topbar.menu} onClick={() => setMenuOpen(true)}>
            ☰
          </button>
        </div>
      </header>

      <InfoBar view={view} />

      <main className="table">
        <TableFelt />
        <div className="center">
          <div className="trick-wrap">
            <TrickArea trick={trick} hold={hold} myTurn={myTurnToPlay} />
            <CombosBanner view={view} trickIndex={trickIndex} />
          </div>
        </div>
        <SeatPanel view={view} seat={2} trick={trick} trickIndex={trickIndex} />
        <SeatPanel view={view} seat={1} trick={trick} trickIndex={trickIndex} />
        <SeatPanel view={view} seat={3} trick={trick} trickIndex={trickIndex} />
        <SeatPanel view={view} seat={0} trick={trick} trickIndex={trickIndex} />
        <ActionPanel view={view} act={act} />
      </main>

      <Hand view={view} hold={hold} act={act} />

      {view.phase === 'redeal' && <div className="toast">{m.table.redeal}</div>}

      {showResult && (
        <DealResultModal
          result={view.result!}
          scores={match.scores}
          nextLabel={matchOver ? m.dealResult.matchResult : m.dealResult.nextDeal}
          onNext={matchOver ? () => setMatchOverOpen(true) : nextDeal}
        />
      )}
      {matchOver && matchOverOpen && (
        <MatchOverModal winner={match.winner!} scores={match.scores} onNewGame={startNewGame} />
      )}
      {menuOpen && (
        <Menu
          onNewGame={startNewGame}
          onCloneSettings={() => {
            setMenuOpen(false);
            setSettingsOpen(true);
          }}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {settingsOpen && <CloneSettingsPanel clone={clone} onClose={closeSettings} />}

      <div className="rotate-hint">
        <span className="icon">📱</span>
        {m.table.rotate}
      </div>
    </div>
  );
}

/** Строка под счётом: торг или заказ, взятки, засчитанные комбинации. Всегда в одну строку. */
function InfoBar({ view }: { view: PlayerView }) {
  const { m } = useI18n();
  const items: { text: string; fixed?: boolean }[] = [];
  if (view.phase === 'bidding') {
    const { high, contra, recontra } = view.bidding;
    const doubling = doublingSuffix(m, contra !== null, recontra !== null);
    items.push({
      text: high
        ? format(m.info.highBid, { bid: bidLabel(m, high.value, high.strain), seat: m.seats[high.seat] }) + doubling
        : m.info.bidding,
    });
    items.push({ text: format(m.info.dealer, { seat: m.seats[view.dealer] }) });
  } else if (view.contract) {
    const c = view.contract;
    items.push({
      text: format(m.info.contract, { bid: bidLabel(m, c.value, c.strain), team: m.teams[c.team] }) +
        doublingSuffix(m, c.contra, c.recontra),
    });
    const [we, they] = tricksByTeam(view);
    items.push({ text: format(m.info.tricks, { we, they }), fixed: true });
    if (view.shownCombos && view.declarationsWinnerTeam !== null) {
      const sum = view.shownCombos.reduce((s, x) => s + x.combo.points, 0);
      items.push({ text: format(m.info.combos, { team: m.teams[view.declarationsWinnerTeam], points: sum }) });
    }
  }
  return (
    <div className="infobar">
      {items.map(({ text, fixed }) => (
        <span key={text} className={`pill ${fixed ? 'fixed' : ''}`}>
          {text}
        </span>
      ))}
    </div>
  );
}

/** Значок настроек: три ползунка. */
function SettingsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </svg>
  );
}
