import { useCallback, useEffect, useState } from 'react';
import type { CloneSettings } from '../game/cloneSettings';
import { DELAY, type LocalGame } from '../game/useLocalGame';
import { displayedTrick } from '../game/viewHelpers';
import { useI18n } from '../i18n/I18nProvider';
import { BidPanel, GameActions } from './ActionPanel';
import { CloneSettingsPanel } from './CloneSettings';
import { Hand } from './Hand';
import { LastTrick, Scoreboard } from './Hud';
import { MatchOverModal, Menu, RoundResult } from './Modals';
import { ComboReveal, SeatPanel, TableFelt, TrickArea } from './Table';

/**
 * Игровой стол, раскладка как на bazarblot.am: слева вверху меню и последняя взятка,
 * справа вверху счёт и заказ, партнёр сверху, соперники по бокам, вы внизу, рука крупным веером.
 */
export function GameScreen({ game, clone }: { game: LocalGame; clone: CloneSettings }) {
  const { m } = useI18n();
  const { match, view, hold, act, nextDeal, newGame } = game;
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [matchOverOpen, setMatchOverOpen] = useState(false);
  const { trick, index: trickIndex } = displayedTrick(view, hold);
  const matchOver = match.winner !== null;
  const showResult = view.phase === 'finished' && !hold && view.result !== null && !matchOverOpen;

  const startNewGame = () => {
    setMenuOpen(false);
    setMatchOverOpen(false);
    newGame();
  };

  const continueAfterResult = useCallback(() => {
    if (matchOver) setMatchOverOpen(true);
    else nextDeal();
  }, [matchOver, nextDeal]);

  // «Итоги раунда» закрываются сами, дальше — следующая раздача или итог матча.
  useEffect(() => {
    if (!showResult) return;
    const timer = setTimeout(continueAfterResult, DELAY.result);
    return () => clearTimeout(timer);
  }, [showResult, continueAfterResult]);

  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  return (
    <div className="app">
      <div className="stage">
        <TableFelt />
        <div className="center">
          <TrickArea trick={trick} hold={hold} />
        </div>
        <SeatPanel view={view} seat={2} trick={trick} trickIndex={trickIndex} />
        <SeatPanel view={view} seat={1} trick={trick} trickIndex={trickIndex} />
        <SeatPanel view={view} seat={3} trick={trick} trickIndex={trickIndex} />
        <ComboReveal view={view} hold={hold} trick={trick} trickIndex={trickIndex} />

        <div className="hud-left">
          <button className="icon-btn menu-btn" aria-label={m.hud.menu} onClick={() => setMenuOpen(true)}>
            ☰
          </button>
          <LastTrick view={view} hold={hold} />
        </div>
        <Scoreboard match={match} view={view} hold={hold} />

        <Hand key={match.dealNumber} view={view} hold={hold} act={act} />
        <div className="bottom-bar" />
        <SeatPanel view={view} seat={0} trick={trick} trickIndex={trickIndex} />
        <GameActions view={view} act={act} />
        <BidPanel view={view} act={act} />

        {showResult && <RoundResult result={view.result!} view={view} onContinue={continueAfterResult} />}
      </div>

      {matchOver && matchOverOpen && (
        <MatchOverModal winner={match.winner!} scores={match.scores} onNewGame={startNewGame} />
      )}
      {menuOpen && (
        <Menu
          target={match.target}
          dealNumber={match.dealNumber}
          onNewGame={startNewGame}
          onCloneSettings={() => {
            setMenuOpen(false);
            setSettingsOpen(true);
          }}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {settingsOpen && <CloneSettingsPanel clone={clone} onClose={closeSettings} />}
    </div>
  );
}
