import { useEffect } from 'react';
import type { TableMode } from '@blot/protocol';
import { useCloneSettings } from '../game/cloneSettings';
import { HUMAN } from '../game/game';
import { savedBalance, savedName, useConnection, useFlash } from '../game/useConnection';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { Avatar } from './Table';

interface MainMenuProps {
  onPlayBots: () => void;
  onPlayOnline: (mode: TableMode) => void;
  onProfile: () => void;
  onSignedOut: () => void;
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
 * Главное меню: та же рамка и фон, что у стола. Справа вверху — профиль с фишками: меню само
 * спрашивает их у сервера (там же начисляется ежедневный бонус), а без связи показывает запомненные.
 */
export function MainMenu({ onPlayBots, onPlayOnline, onProfile, onSignedOut }: MainMenuProps) {
  const { m } = useI18n();
  const { rules } = useCloneSettings();
  const connection = useConnection(rules, { profileOnly: true });
  const bonus = useFlash(connection.bonus);
  const name = connection.account?.name ?? savedName();
  const balance = connection.account?.balance ?? savedBalance();

  useEffect(() => {
    if (connection.signedOut) onSignedOut();
  }, [connection.signedOut, onSignedOut]);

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
        </div>
      </div>
      {bonus && <div className="notice">{format(m.money.bonus, { n: bonus.amount })}</div>}
    </div>
  );
}
