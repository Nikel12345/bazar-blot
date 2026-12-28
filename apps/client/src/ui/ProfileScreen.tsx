import { useState, type FormEvent } from 'react';
import { LOGIN_PROVIDERS, NAME_MAX, type LoginProvider } from '@blot/protocol';
import { savedAccount, useFlash, type Connection } from '../game/useConnection';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { AccountPicker, PROVIDER_NAMES } from './AccountPicker';
import { GoogleButton, googleAvailable } from './GoogleButton';

interface ProfileScreenProps {
  /** Соединение только для профиля — общее с главным меню, так что обычно уже на связи. */
  connection: Connection;
  onBack: () => void;
}

/**
 * Профиль: имя, привязанные сервисы, выход. Открывается сразу: пока нет ответа сервера,
 * виден профиль, запомненный на устройстве, а кнопки, которым нужен сервер, ждут связи.
 */
export function ProfileScreen({ connection, onBack }: ProfileScreenProps) {
  const { m } = useI18n();
  const { send } = connection;
  const account = connection.account ?? savedAccount();
  const online = connection.link === 'open' && connection.account !== null;
  const error = useFlash(connection.error)?.code;
  const bonus = useFlash(connection.bonus);
  const [draft, setDraft] = useState<string | null>(null);
  const [linking, setLinking] = useState<LoginProvider | null>(null);

  const shownName = draft ?? account?.name ?? '';
  const newName = shownName.trim();
  const canRename = online && account !== null && newName !== '' && newName !== account.name;
  const rename = (event: FormEvent) => {
    event.preventDefault();
    if (!canRename) return;
    send({ t: 'rename', name: newName });
    setDraft(null);
  };

  return (
    <div className="app">
      <div className="profile">
        <h1>{m.profile.title}</h1>
        <div className="profile-card">
          {!online && (
            <p className="profile-note">{connection.link === 'lost' ? m.online.lost : m.online.connecting}</p>
          )}
          {account && (
            <>
              <form className="profile-name" onSubmit={rename}>
                <label htmlFor="profile-name">{m.profile.name}</label>
                <div className="profile-row">
                  <input
                    id="profile-name"
                    value={shownName}
                    maxLength={NAME_MAX}
                    autoComplete="nickname"
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <button className="btn-dark" disabled={!canRename}>
                    {m.profile.save}
                  </button>
                </div>
              </form>
              <div className="profile-balance">{format(m.money.balance, { n: account.balance })}</div>
              <p className="profile-note">{m.profile.signedIn}</p>
              <div className="profile-logins">
                {LOGIN_PROVIDERS.map((provider) => {
                  const label = { provider: PROVIDER_NAMES[provider] };
                  return account.logins.includes(provider) ? (
                    <div key={provider} className="profile-linked">
                      ✓ {format(m.profile.linked, label)}
                    </div>
                  ) : provider === 'google' && googleAvailable ? (
                    <GoogleButton
                      key={provider}
                      label={format(m.profile.link, label)}
                      className="btn-dark"
                      disabled={!online}
                      onCredential={(credential) => send({ t: 'login', provider, credential })}
                    />
                  ) : (
                    <button
                      key={provider}
                      className="btn-dark"
                      disabled={!online || !connection.testLogin}
                      onClick={() => setLinking(provider)}
                    >
                      {format(m.profile.link, label)}
                    </button>
                  );
                })}
              </div>
              {online && !connection.testLogin && !account.logins.includes('telegram') && (
                <p className="profile-note">{m.login.soon}</p>
              )}
              <button className="btn-dark" disabled={!online} onClick={() => send({ t: 'logout' })}>
                {m.profile.logout}
              </button>
            </>
          )}
        </div>
        <button className="btn-dark profile-back" onClick={onBack}>
          {m.profile.back}
        </button>
      </div>

      {linking && (
        <AccountPicker
          provider={linking}
          onPick={(credential) => {
            send({ t: 'login', provider: linking, credential });
            setLinking(null);
          }}
          onCancel={() => setLinking(null)}
        />
      )}
      {connection.link === 'replaced' && <div className="notice">{m.online.replaced}</div>}
      {bonus && <div className="notice">{format(m.money.bonus, { n: bonus.amount })}</div>}
      {error && <div className="notice error">{m.online.errors[error]}</div>}
    </div>
  );
}
