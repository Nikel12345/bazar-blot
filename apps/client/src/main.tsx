import { StrictMode, useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SEATS } from '@blot/engine';
import type { TableMode } from '@blot/protocol';
import { useCloneSettings } from './game/cloneSettings';
import { forgetProfile, hasProfile } from './game/useConnection';
import { AUTO_PLAY, useLocalGame } from './game/useLocalGame';
import { I18nProvider, useI18n } from './i18n/I18nProvider';
import { GameScreen } from './ui/GameScreen';
import { LoginScreen } from './ui/LoginScreen';
import { MainMenu } from './ui/MainMenu';
import { OnlineScreen } from './ui/OnlineScreen';
import { ProfileScreen } from './ui/ProfileScreen';
import './styles.css';

/** Партия с ботами. Пока открыто главное меню, её нет, и боты в фоне не ходят. */
function BotGame({ onMainMenu }: { onMainMenu: () => void }) {
  const { m } = useI18n();
  const clone = useCloneSettings();
  const game = useLocalGame(clone.rules);
  const names = SEATS.map((seat) => m.seats[seat]);
  return <GameScreen game={game} names={names} clone={clone} canRestart onMainMenu={onMainMenu} />;
}

type Screen = 'menu' | 'bots' | 'profile' | TableMode;

/**
 * Без профиля в игре ничего нельзя: сначала экран входа. Вход запоминается на устройстве,
 * так что дальше игра с ботами открывается и без интернета.
 */
function App() {
  const [signedIn, setSignedIn] = useState(hasProfile);
  // С отладочным ?auto игра начинается сразу, без входа и главного меню.
  const [screen, setScreen] = useState<Screen>(AUTO_PLAY ? 'bots' : 'menu');
  const toMenu = useCallback(() => setScreen('menu'), []);
  const onSignedIn = useCallback(() => setSignedIn(true), []);
  const onSignedOut = useCallback(() => {
    forgetProfile();
    setSignedIn(false);
    setScreen('menu');
  }, []);

  if (!signedIn && !(AUTO_PLAY && screen === 'bots')) return <LoginScreen onSignedIn={onSignedIn} />;
  if (screen === 'bots') return <BotGame onMainMenu={toMenu} />;
  if (screen === 'profile') return <ProfileScreen onBack={toMenu} onSignedOut={onSignedOut} />;
  if (screen === 'menu') {
    return (
      <MainMenu
        onPlayBots={() => setScreen('bots')}
        onPlayOnline={setScreen}
        onProfile={() => setScreen('profile')}
        onSignedOut={onSignedOut}
      />
    );
  }
  return <OnlineScreen key={screen} mode={screen} onExit={toMenu} onSignedOut={onSignedOut} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
