import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useCloneSettings } from './game/cloneSettings';
import { useLocalGame } from './game/useLocalGame';
import { I18nProvider } from './i18n/I18nProvider';
import { GameScreen } from './ui/GameScreen';
import './styles.css';

function App() {
  const clone = useCloneSettings();
  const game = useLocalGame(clone.rules);
  return <GameScreen game={game} clone={clone} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
