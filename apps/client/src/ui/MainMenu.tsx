import { useCallback, useState } from 'react';
import type { TableMode } from '@blot/protocol';
import type { CloneSettings } from '../game/cloneSettings';
import { HUMAN } from '../game/game';
import { savedAccount, useFlash, type Connection } from '../game/useConnection';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { CloneSettingsPanel } from './CloneSettings';
import { Avatar } from './Table';

interface MainMenuProps {
  /** Соединение только для профиля — общее с экраном профиля. */
  connection: Connection;
  clone: CloneSettings;
  onPlayBots: () => void;
  onPlayOnline: (mode: TableMode) => void;
  onProfile: () => void;
}

/** Надпись BLOT с мастями — на главном меню и экране входа. */
export function Logo() {
  const { m } = useI18n();
  return (
    <h1 className="logo" aria-label={m.app.title}>
      <span className="suits" aria-hidden="true">
        ♠&#xFE0E; <span className="red">♥&#xFE0E;</span> <span className="red">♦&#xFE0E;</span> ♣&#xFE0E;
      </span>
      <span className="word" aria-hidden="true">
        BLOT
      </span>
    </h1>
  );
}

/**
 * Главное меню: та же рамка и фон, что у стола. Справа вверху — профиль с фишками: меню
 * спрашивает их у сервера (там же начисляется ежедневный бонус), а без связи показывает запомненные.
 */
export function MainMenu({ connection, clone, onPlayBots, onPlayOnline, onProfile }: MainMenuProps) {
  const { m } = useI18n();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const bonus = useFlash(connection.bonus);
  const account = connection.account ?? savedAccount();
  const name = account?.name ?? null;
  const balance = account?.balance ?? null;

  return (
    <div className="app">
      <button className="profile-chip" onClick={onProfile}>
        <Avatar seat={HUMAN} name="" />
        <span className="chip-name">{name ?? m.profile.title}</span>
        {balance !== null && (
          <span className="chip-balance" aria-label={format(m.money.balance, { n: balance })}>
            {balance}
          </span>
        )}
      </button>
      <div className="main-menu">
        <Logo />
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
          <button className="btn-dark" onClick={() => setSettingsOpen(true)}>
            {m.clone.title}
          </button>
        </div>
      </div>
      {settingsOpen && <CloneSettingsPanel clone={clone} onClose={closeSettings} />}
      {bonus && <div className="notice">{format(m.money.bonus, { n: bonus.amount })}</div>}
    </div>
  );
}
