import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SEATS } from '@blot/engine';
import type { TableMode } from '@blot/protocol';
import { useCloneSettings } from './game/cloneSettings';
import { AUTO_PLAY, useLocalGame } from './game/useLocalGame';
import { I18nProvider, useI18n } from './i18n/I18nProvider';
import { GameScreen } from './ui/GameScreen';
import { MainMenu } from './ui/MainMenu';
import { OnlineScreen } from './ui/OnlineScreen';
import './styles.css';

/** Партия с ботами. Пока открыто главное меню, её нет, и боты в фоне не ходят. */
function BotGame({ onMainMenu }: { onMainMenu: () => void }) {
  const { m } = useI18n();
  const clone = useCloneSettings();
  const game = useLocalGame(clone.rules);
  const names = SEATS.map((seat) => m.seats[seat]);
  return <GameScreen game={game} names={names} clone={clone} canRestart onMainMenu={onMainMenu} />;
}

type Screen = 'menu' | 'bots' | TableMode;

function App() {
  // С отладочным ?auto игра начинается сразу, без главного меню.
  const [screen, setScreen] = useState<Screen>(AUTO_PLAY ? 'bots' : 'menu');
  const toMenu = () => setScreen('menu');
  if (screen === 'bots') return <BotGame onMainMenu={toMenu} />;
  if (screen === 'menu') return <MainMenu onPlayBots={() => setScreen('bots')} onPlayOnline={setScreen} />;
  return <OnlineScreen key={screen} mode={screen} onExit={toMenu} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
