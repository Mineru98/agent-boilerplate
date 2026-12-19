import type { DemoPreset, JwtClaims } from '@repo/shared-types';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useToast } from '@/shared/ui';
import { authApi } from '../api/authApi';
import { broadcastAuthToken } from '../lib/authBridge';
import { ROLE_LABELS } from './roles';

export interface SessionContextValue {
  presets: readonly DemoPreset[];
  activePreset: DemoPreset | null;
  token: string | null;
  claims: JwtClaims | null;
  loginWithPreset: (presetId: string) => Promise<void>;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [presets, setPresets] = useState<DemoPreset[]>([]);
  const [activePreset, setActivePreset] = useState<DemoPreset | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [claims, setClaims] = useState<JwtClaims | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const list = await authApi.listPresets();
        setPresets(list);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : '인증 서버에 연결할 수 없습니다.',
          'danger',
        );
      }
    })();
  }, [showToast]);

  const completeSignIn = useCallback(
    (nextToken: string, nextClaims: JwtClaims, allPresets: readonly DemoPreset[]) => {
      const matched =
        allPresets.find(
          (p) => p.tenant_id === nextClaims.tenant_id && p.role === nextClaims.role,
        ) ?? null;

      setToken(nextToken);
      setClaims(nextClaims);
      setActivePreset(matched);
      broadcastAuthToken(nextToken);

      if (matched) {
        showToast(
          `${matched.company} · ${matched.name}(${ROLE_LABELS[matched.role]})님으로 접속했습니다.`,
          'success',
        );
      }
    },
    [showToast],
  );

  const loginWithPreset = useCallback(
    async (presetId: string) => {
      try {
        const res = await authApi.loginPreset(presetId);
        completeSignIn(res.token, res.claims, presets);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '로그인에 실패했습니다.', 'danger');
      }
    },
    [completeSignIn, presets, showToast],
  );

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.loginCredentials(email, password);
      completeSignIn(res.token, res.claims, presets);
    },
    [completeSignIn, presets],
  );

  const logout = useCallback(() => {
    setToken(null);
    setClaims(null);
    setActivePreset(null);
    broadcastAuthToken(null);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      presets,
      activePreset,
      token,
      claims,
      loginWithPreset,
      loginWithCredentials,
      logout,
    }),
    [presets, activePreset, token, claims, loginWithPreset, loginWithCredentials, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return ctx;
}
