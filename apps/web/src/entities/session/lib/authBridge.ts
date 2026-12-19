declare global {
  interface Window {
    __ERP_AUTH_TOKEN__?: string | null;
  }
}

const SESSION_TOKEN_KEY = 'erp_jwt';

export function broadcastAuthToken(token: string | null): void {
  window.__ERP_AUTH_TOKEN__ = token;
  if (token) {
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  } else {
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  }
  window.dispatchEvent(new CustomEvent('auth:changed', { detail: { token } }));
  window.postMessage({ type: 'auth:changed', token }, window.location.origin);
}
