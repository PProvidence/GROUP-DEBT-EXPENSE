'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiRequest } from './api';
import { AuthResponse, Tokens, UserSummary } from './types';

interface AuthContextValue {
  ready: boolean;
  user: UserSummary | null;
  tokens: Tokens | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  api: <T>(path: string, options?: { method?: string; body?: unknown; query?: Record<string, string | number | boolean | undefined> }) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const STORAGE_KEY = 'group-expense-auth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const refreshPromiseRef = useRef<Promise<AuthResponse> | null>(null);

  useEffect(() => {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthResponse;
      setUser(parsed.user);
      setTokens(parsed.tokens);
    }
    setReady(true);
  }, []);

  const persist = useCallback((response: AuthResponse) => {
    setUser(response.user);
    setTokens(response.tokens);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(response));
  }, []);

  const clearSession = useCallback(() => {
    setUser(null);
    setTokens(null);
    window.localStorage.removeItem(STORAGE_KEY);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiRequest<AuthResponse>('/auth/login', {
        method: 'POST',
        body: { email, password }
      });
      persist(response);
    },
    [persist]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const response = await apiRequest<AuthResponse>('/auth/register', {
        method: 'POST',
        body: { name, email, password }
      });
      persist(response);
    },
    [persist]
  );

  const logout = useCallback(async () => {
    const refreshToken = tokens?.refreshToken;
    clearSession();
    if (refreshToken) {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: { refreshToken }
      }).catch(() => undefined);
    }
  }, [clearSession, tokens]);

  const refreshAuth = useCallback(async (refreshToken: string) => {
    refreshPromiseRef.current ??= apiRequest<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken }
    }).finally(() => {
      refreshPromiseRef.current = null;
    });

    return refreshPromiseRef.current;
  }, []);

  const api = useCallback(
    async <T,>(path: string, options: { method?: string; body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {}) => {
      try {
        return await apiRequest<T>(path, {
          ...options,
          token: tokens?.accessToken
        });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || !tokens?.refreshToken) {
          throw error;
        }

        try {
          const refreshed = await refreshAuth(tokens.refreshToken);
          persist(refreshed);
          return await apiRequest<T>(path, {
            ...options,
            token: refreshed.tokens.accessToken
          });
        } catch (refreshError) {
          clearSession();
          throw refreshError;
        }
      }
    },
    [clearSession, persist, refreshAuth, tokens]
  );

  const value = useMemo(
    () => ({ ready, user, tokens, login, register, logout, api }),
    [ready, user, tokens, login, register, logout, api]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return value;
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { ready, tokens } = useAuth();

  useEffect(() => {
    if (ready && !tokens) {
      router.replace('/login');
    }
  }, [ready, tokens, router]);

  if (!ready || !tokens) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <p className="text-sm text-muted-foreground">Loading workspace...</p>
      </main>
    );
  }

  return <>{children}</>;
}
