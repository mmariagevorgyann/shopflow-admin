import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { createDemoApi } from './demo';
import { createHttpApi } from './http';
import type { Api, Session } from './types';

interface AuthValue {
  api: Api;
  session: Session | null;
  isDemo: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);
const KEY = 'shopflow-admin-session';

function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

/**
 * Holds the signed-in session and the API client. With no VITE_API_URL the app uses the built-in demo API;
 * otherwise it calls the real ShopFlow server and signs out automatically when the token is rejected.
 */
export function AuthProvider({ children, api: injected }: { children: ReactNode; api?: Api }) {
  const [session, setSession] = useState<Session | null>(readSession);
  const baseUrl = import.meta.env.VITE_API_URL as string | undefined;
  const isDemo = !injected && !baseUrl;

  const signOut = useCallback(() => {
    sessionStorage.removeItem(KEY);
    setSession(null);
  }, []);

  const api = useMemo<Api>(() => {
    if (injected) return injected;
    if (!baseUrl) return createDemoApi();
    return createHttpApi(baseUrl, { getToken: () => readSession()?.token ?? null, onUnauthorized: signOut });
  }, [injected, baseUrl, signOut]);

  const signIn = useCallback(async (email: string, password: string) => {
    const s = await api.login(email, password);
    if (s.user.role !== 'admin') throw new Error('This account is not an admin. Sign in with an admin account.');
    sessionStorage.setItem(KEY, JSON.stringify(s));
    setSession(s);
  }, [api]);

  const value = useMemo(() => ({ api, session, isDemo, signIn, signOut }), [api, session, isDemo, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const useApi = () => useAuth().api;
