import { useEffect, useState, type FormEvent } from 'react';
import { LOGIN_PROVIDERS, NAME_MAX, type LoginProvider } from '@blot/protocol';
import { useCloneSettings } from '../game/cloneSettings';
import { useConnection, useFlash } from '../game/useConnection';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { AccountPicker, PROVIDER_NAMES } from './AccountPicker';

interface ProfileScreenProps {
  onBack: () => void;
  onSignedOut: () => void;
}

/** Профиль: имя, привязанные сервисы, выход. */
export function ProfileScreen({ onBack, onSignedOut }: ProfileScreenProps) {
  const { m } = useI18n();
  const { rules } = useCloneSettings();
  const connection = useConnection(rules, { profileOnly: true });
  const { account, send } = connection;
  const error = useFlash(connection.error)?.code;
  const bonus = useFlash(connection.bonus);
  const [draft, setDraft] = useState<string | null>(null);
  const [linking, setLinking] = useState<LoginProvider | null>(null);

  useEffect(() => {
    if (connection.signedOut) onSignedOut();
  }, [connection.signedOut, onSignedOut]);

  const shownName = draft ?? account?.name ?? '';
  const newName = shownName.trim();
  const canRename = account !== null && newName !== '' && newName !== account.name;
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
          {!account ? (
            <p className="profile-note">{connection.link === 'lost' ? m.online.lost : m.online.connecting}</p>
          ) : (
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
                  ) : (
                    <button
                      key={provider}
                      className="btn-dark"
                      disabled={!connection.testLogin}
                      onClick={() => setLinking(provider)}
                    >
                      {format(m.profile.link, label)}
                    </button>
                  );
                })}
              </div>
              {!connection.testLogin && <p className="profile-note">{m.login.soon}</p>}
              <button className="btn-dark" onClick={() => send({ t: 'logout' })}>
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
