import { useEffect, useState } from 'react';
import { LOGIN_PROVIDERS, type LoginProvider } from '@blot/protocol';
import { useCloneSettings } from '../game/cloneSettings';
import { useConnection, useFlash } from '../game/useConnection';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { AccountPicker, PROVIDER_NAMES } from './AccountPicker';
import { GoogleButton, googleAvailable } from './GoogleButton';
import { Logo } from './MainMenu';

/** Первый экран, пока на устройстве не выполнен вход: без профиля в игре ничего нельзя. */
export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const { m } = useI18n();
  const { rules } = useCloneSettings();
  const connection = useConnection(rules, { profileOnly: true });
  const error = useFlash(connection.error)?.code;
  const bonus = useFlash(connection.bonus);
  const [picking, setPicking] = useState<LoginProvider | null>(null);

  useEffect(() => {
    if (connection.account) onSignedIn();
  }, [connection.account, onSignedIn]);

  const online = connection.link === 'open';
  const ready = online && connection.testLogin;
  let status: string | null = null;
  if (connection.link === 'connecting') status = m.online.connecting;
  else if (connection.link === 'lost') status = m.online.lost;
  else if (!connection.testLogin) status = googleAvailable ? m.login.soon : m.login.secureOnly;

  return (
    <div className="app">
      <div className="main-menu">
        <Logo />
        <div className="main-menu-actions">
          <p className="login-prompt">{m.login.prompt}</p>
          {LOGIN_PROVIDERS.map((provider) =>
            provider === 'google' && googleAvailable ? (
              <GoogleButton
                key={provider}
                label={format(m.login.with, { provider: PROVIDER_NAMES[provider] })}
                disabled={!online}
                onCredential={(credential) => connection.send({ t: 'login', provider, credential })}
              />
            ) : (
              <button
                key={provider}
                className={provider === 'google' ? 'btn-declare' : 'btn-dark'}
                disabled={!ready}
                onClick={() => setPicking(provider)}
              >
                {format(m.login.with, { provider: PROVIDER_NAMES[provider] })}
              </button>
            ),
          )}
          {status && <p className="login-status">{status}</p>}
        </div>
      </div>
      {picking && (
        <AccountPicker
          provider={picking}
          onPick={(credential) => {
            connection.send({ t: 'login', provider: picking, credential });
            setPicking(null);
          }}
          onCancel={() => setPicking(null)}
        />
      )}
      {bonus && <div className="notice">{format(m.money.bonus, { n: bonus.amount })}</div>}
      {error && <div className="notice error">{m.online.errors[error]}</div>}
    </div>
  );
}
