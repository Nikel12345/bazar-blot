import type { TableMode } from '@blot/protocol';
import { useI18n } from '../i18n/I18nProvider';

interface MainMenuProps {
  onPlayBots: () => void;
  onPlayOnline: (mode: TableMode) => void;
}

/** Главное меню: та же рамка и фон, что у стола. */
export function MainMenu({ onPlayBots, onPlayOnline }: MainMenuProps) {
  const { m } = useI18n();
  return (
    <div className="app">
      <div className="main-menu">
        <h1 className="logo" aria-label={m.app.title}>
          <span className="suits" aria-hidden="true">
            ♠&#xFE0E; <span className="red">♥&#xFE0E;</span> <span className="red">♦&#xFE0E;</span> ♣&#xFE0E;
          </span>
          <span className="word" aria-hidden="true">
            BLOT
          </span>
        </h1>
        <div className="main-menu-actions">
          <button className="btn-declare" onClick={onPlayBots}>
            {m.home.bots}
          </button>
          <button className="btn-dark" onClick={() => onPlayOnline('team')}>
            {m.home.online}
          </button>
          <button className="btn-dark" onClick={() => onPlayOnline('duel')}>
            {m.home.onlineBotPartner}
          </button>
        </div>
      </div>
    </div>
  );
}
