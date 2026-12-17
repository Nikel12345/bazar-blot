import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Seat } from '@blot/engine';
import type { CloneSettings } from '../game/cloneSettings';
import { DELAY, type Game } from '../game/game';
import { displayedTrick } from '../game/viewHelpers';
import { useI18n } from '../i18n/I18nProvider';
import { BidPanel, GameActions } from './ActionPanel';
import { CloneSettingsPanel } from './CloneSettings';
import { Hand } from './Hand';
import { LastTrick, Scoreboard } from './Hud';
import { MatchOverModal, Menu, RoundResult } from './Modals';
import { ComboReveal, SeatPanel, TableFelt, TrickArea } from './Table';

interface GameScreenProps {
  game: Game;
  /** Имена по местам, 0 — вы. */
  names: readonly string[];
  /** Сетевая игра: кто из игроков сейчас не в сети (по местам). */
  offline?: readonly boolean[];
  /** Сетевая игра: когда по часам устройства у того, чей ход, выйдет время. */
  turnDeadline?: number | null;
  /** Настройка клона в меню — только в игре с ботами. */
  clone?: CloneSettings;
  /** «Новая игра» в меню — только в игре с ботами. */
  canRestart?: boolean;
  onMainMenu: () => void;
  /** Поверх стола: сообщения о связи и подтверждения. */
  children?: ReactNode;
}

/**
 * Игровой стол, раскладка как на bazarblot.am: слева вверху меню и последняя взятка,
 * справа вверху счёт и заказ, партнёр сверху, соперники по бокам, вы внизу, рука крупным веером.
 */
export function GameScreen({ game, names, offline, turnDeadline, clone, canRestart, onMainMenu, children }: GameScreenProps) {
  const { m } = useI18n();
  const { view, hold, act, nextDeal, newGame } = game;
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [matchOverOpen, setMatchOverOpen] = useState(false);
  const { trick, index: trickIndex } = displayedTrick(view, hold);
  const matchOver = game.winner !== null;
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

  const seat = (s: Seat) => (
    <SeatPanel
      view={view}
      seat={s}
      name={names[s]}
      offline={offline?.[s] ?? false}
      turnDeadline={turnDeadline ?? null}
      trick={trick}
      trickIndex={trickIndex}
    />
  );

  return (
    <div className="app">
      <div className="stage">
        <TableFelt />
        <div className="center">
          <TrickArea trick={trick} hold={hold} />
        </div>
        {seat(2)}
        {seat(1)}
        {seat(3)}
        <ComboReveal view={view} names={names} hold={hold} trick={trick} trickIndex={trickIndex} />

        <div className="hud-left">
          <button className="icon-btn menu-btn" aria-label={m.hud.menu} onClick={() => setMenuOpen(true)}>
            ☰
          </button>
          <LastTrick view={view} hold={hold} />
        </div>
        <Scoreboard scores={game.scores} view={view} hold={hold} />

        <Hand key={game.dealNumber} view={view} hold={hold} act={act} />
        <div className="bottom-bar" />
        {seat(0)}
        <GameActions view={view} act={act} />
        <BidPanel view={view} act={act} />

        {showResult && <RoundResult result={view.result!} view={view} onContinue={continueAfterResult} />}
      </div>

      {matchOver && matchOverOpen && (
        <MatchOverModal winner={game.winner!} scores={game.scores} chips={game.chips} onNewGame={startNewGame} />
      )}
      {menuOpen && (
        <Menu
          target={game.target}
          dealNumber={game.dealNumber}
          onNewGame={canRestart ? startNewGame : undefined}
          onMainMenu={() => {
            setMenuOpen(false);
            onMainMenu();
          }}
          onCloneSettings={
            clone &&
            (() => {
              setMenuOpen(false);
              setSettingsOpen(true);
            })
          }
          onClose={() => setMenuOpen(false)}
        />
      )}
      {clone && settingsOpen && <CloneSettingsPanel clone={clone} onClose={closeSettings} />}
      {children}
    </div>
  );
}
