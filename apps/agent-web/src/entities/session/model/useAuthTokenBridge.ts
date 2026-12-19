import { useEffect, useState } from 'react';

declare global {
  interface Window {
    __ERP_AUTH_TOKEN__?: string | null;
  }
}

function readInitialToken(): string | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.__ERP_AUTH_TOKEN__ === 'string' && window.__ERP_AUTH_TOKEN__) {
    return window.__ERP_AUTH_TOKEN__;
  }
  try {
    return window.sessionStorage.getItem('erp_jwt');
  } catch {
    return null;
  }
}

export function useAuthTokenBridge(): string | null {
  const [token, setToken] = useState<string | null>(() => readInitialToken());

  useEffect(() => {
    const onCustomAuth = (event: Event) => {
      const custom = event as CustomEvent<{ token?: string | null }>;
      setToken(custom.detail?.token ?? null);
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; token?: string | null } | null;
      if (data?.type === 'auth:changed') {
        setToken(data.token ?? null);
      }
    };

    window.addEventListener('auth:changed', onCustomAuth);
    window.addEventListener('message', onWindowMessage);
    return () => {
      window.removeEventListener('auth:changed', onCustomAuth);
      window.removeEventListener('message', onWindowMessage);
    };
  }, []);

  return token;
}
