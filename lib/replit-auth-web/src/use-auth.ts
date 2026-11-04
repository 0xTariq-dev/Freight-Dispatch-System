import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AuthUser } from "@workspace/api-client-react";

export type { AuthUser };

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authenticate: (user: AuthUser) => void;
  login: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const initialAuthRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    initialAuthRequest.current = controller;

    fetch("/api/auth/user", {
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ user: AuthUser | null }>;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setUser(data.user ?? null);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setUser(null);
          setIsLoading(false);
        }
      })
      .finally(() => {
        if (initialAuthRequest.current === controller) {
          initialAuthRequest.current = null;
        }
      });

    return () => {
      controller.abort();
      if (initialAuthRequest.current === controller) {
        initialAuthRequest.current = null;
      }
    };
  }, []);

  const login = useCallback(() => {
    window.location.href = "/api/login";
  }, []);

  const authenticate = useCallback((authenticatedUser: AuthUser) => {
    initialAuthRequest.current?.abort();
    initialAuthRequest.current = null;
    setUser(authenticatedUser);
    setIsLoading(false);
  }, []);

  const logout = useCallback(() => {
    window.location.href = "/api/logout";
  }, []);

  const value = useMemo<AuthState>(() => ({
    user,
    isLoading,
    isAuthenticated: !!user,
    authenticate,
    login,
    logout,
  }), [user, isLoading, authenticate, login, logout]);

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used within AuthProvider");
  return auth;
}
