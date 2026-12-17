import { TEST_ACCOUNTS, type LoginProvider } from '@blot/protocol';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';

/** Названия сервисов одинаковые на всех языках. */
export const PROVIDER_NAMES: Record<LoginProvider, string> = { google: 'Google', telegram: 'Telegram' };

interface AccountPickerProps {
  provider: LoginProvider;
  /** credential для сервера: test:<номер аккаунта>. */
  onPick: (credential: string) => void;
  onCancel: () => void;
}

/** Заглушка вместо окна Google или Telegram: выбор одного из четырёх тестовых аккаунтов. */
export function AccountPicker({ provider, onPick, onCancel }: AccountPickerProps) {
  const { m } = useI18n();
  const label = { provider: PROVIDER_NAMES[provider] };
  return (
    <div className="overlay" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-label={m.login.pickTitle} onClick={(e) => e.stopPropagation()}>
        <h2>{m.login.pickTitle}</h2>
        <p>{format(m.login.pickNote, label)}</p>
        <div className="picker-accounts">
          {TEST_ACCOUNTS.map((account, i) => (
            <button key={account.id} className="picker-account" onClick={() => onPick(`test:${account.id}`)}>
              <span className={`avatar seat-${(i % 3) + 1}`}>{account.name[0]}</span>
              <span className="picker-text">
                <b>{account.name}</b>
                <small>{provider === 'google' ? account.email : `@${account.username}`}</small>
              </span>
            </button>
          ))}
        </div>
        <button className="btn-dark picker-cancel" onClick={onCancel}>
          {m.login.cancel}
        </button>
      </div>
    </div>
  );
}
