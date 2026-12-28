import { useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { GOOGLE_CLIENT_ID } from '@blot/protocol';
import { useI18n } from '../i18n/I18nProvider';

/** Окно входа Google открывается только на защищённой странице: https или localhost. */
export const googleAvailable = window.isSecureContext;

interface TokenClient {
  requestAccessToken(): void;
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    prompt: string;
    callback: (response: { access_token?: string }) => void;
  }): TokenClient;
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth2 } };
  }
}

interface GoogleSignInPlugin {
  /** ID-токен Google, выданный веб-клиенту игры; ошибка с code 'canceled' — закрыли окно, 'no-account' — нет аккаунта. */
  signIn(options: { serverClientId: string }): Promise<{ idToken: string }>;
}

/** В APK окно входа с сайта Google не открывается — вход идёт через Android (GoogleSignInPlugin.java). */
const nativeGoogle = Capacitor.isNativePlatform() ? registerPlugin<GoogleSignInPlugin>('GoogleSignIn') : null;

let library: Promise<GoogleOAuth2> | null = null;

/** Библиотека входа Google грузится один раз, когда понадобилась первая кнопка. */
function loadGoogle(): Promise<GoogleOAuth2> {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve(window.google!.accounts.oauth2);
    script.onerror = () => {
      // Без сети или при блокировке — попробуем снова, когда кнопка понадобится в следующий раз.
      library = null;
      script.remove();
      reject(new Error('Google sign-in library failed to load'));
    };
    document.head.append(script);
  });
  return library;
}

interface GoogleButtonProps {
  label: string;
  className?: string;
  disabled?: boolean;
  /** Токен доступа Google (сайт) или ID-токен (APK) — сервер проверит, кому он выдан. */
  onCredential: (credential: string) => void;
}

/**
 * Кнопка входа Google в стиле игры. Окно Google браузер откроет только прямо по нажатию,
 * поэтому кнопка неактивна, пока не загрузилась библиотека Google.
 */
export function GoogleButton({ label, className = 'btn-declare', disabled = false, onCredential }: GoogleButtonProps) {
  const { m } = useI18n();
  const [client, setClient] = useState<TokenClient | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signInError, setSignInError] = useState<'error' | 'no-account' | null>(null);
  const receive = useRef(onCredential);

  useEffect(() => {
    receive.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (nativeGoogle) return;
    let live = true;
    loadGoogle().then(
      (oauth2) => {
        if (!live) return;
        const tokenClient = oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          // Только номер и имя: почта игре не нужна.
          scope: 'openid profile',
          // Каждый раз спрашивать аккаунт: на общем устройстве не войти молча чужим.
          prompt: 'select_account',
          callback: (response) => {
            if (response.access_token) receive.current(response.access_token);
          },
        });
        setClient(tokenClient);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  async function signInNative(plugin: GoogleSignInPlugin) {
    setBusy(true);
    setSignInError(null);
    try {
      const { idToken } = await plugin.signIn({ serverClientId: GOOGLE_CLIENT_ID });
      receive.current(idToken);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== 'canceled') {
        console.error(error);
        setSignInError(code === 'no-account' ? 'no-account' : 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <p className="login-status">{m.login.googleFailed}</p>;
  const button = (
    <button
      className={`${className} google-login`}
      disabled={disabled || busy || (!nativeGoogle && !client)}
      onClick={() => (nativeGoogle ? void signInNative(nativeGoogle) : client?.requestAccessToken())}
    >
      <span className="google-logo" aria-hidden="true">
        <svg viewBox="0 0 48 48">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
      </span>
      {label}
    </button>
  );
  return signInError ? (
    <>
      {button}
      <p className="login-status">{signInError === 'no-account' ? m.login.googleNoAccount : m.login.googleError}</p>
    </>
  ) : (
    button
  );
}
