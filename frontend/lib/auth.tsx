"use client";

/**
 * Client session — stores the auth token + current user in localStorage and
 * exposes a `useSession()` hook (a small React context).
 *
 * The mock backend issues an opaque token (= userId); we persist it and the
 * user object, keep `lib/api.ts` in sync via `setAuthToken`, and re-validate
 * against `GET /auth/me` on mount (best-effort; cached data shows offline).
 *
 * NOTE: this file is `.tsx` (not `.ts`) because it ships a React provider.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, setAuthToken } from "./api";
import type { AuthPayload, LoginInput, RegisterInput, User } from "./types";

const TOKEN_KEY = "stakes.token";
const USER_KEY = "stakes.user";

export type SessionStatus = "loading" | "authenticated" | "anonymous";

export interface SessionContextValue {
  status: SessionStatus;
  user: User | null;
  token: string | null;
  /** Persist a { user, token } payload (e.g. from register/login). */
  signIn: (payload: AuthPayload) => void;
  /** Register, persist the session, and return the user. */
  register: (input: RegisterInput) => Promise<User>;
  /** Log in by email, persist the session, and return the user. */
  login: (input: LoginInput) => Promise<User>;
  /** Clear the session. */
  signOut: () => void;
  /** Re-fetch the current user from the API. */
  refresh: () => Promise<void>;
  /** Patch the cached user (e.g. after a wallet change). */
  updateUser: (patch: Partial<User>) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/* --------------------------------------------------------- storage utils -- */

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function persist(token: string | null, user: User | null): void {
  setAuthToken(token);
  if (typeof window === "undefined") return;
  try {
    if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(USER_KEY);
  } catch {
    /* storage unavailable — in-memory state still holds */
  }
}

/* -------------------------------------------------------------- provider -- */

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const didInit = useRef(false);

  // Hydrate from storage, then re-validate against the API.
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;

    const storedToken = getStoredToken();
    const storedUser = getStoredUser();

    if (!storedToken) {
      setStatus("anonymous");
      return;
    }

    setAuthToken(storedToken);
    setToken(storedToken);
    setUser(storedUser);
    setStatus(storedUser ? "authenticated" : "loading");

    let cancelled = false;
    api.auth
      .me()
      .then((fresh) => {
        if (cancelled) return;
        setUser(fresh);
        setStatus("authenticated");
        persist(storedToken, fresh);
      })
      .catch(() => {
        if (cancelled) return;
        // Token rejected — clear it. Keep cached user only if the failure was
        // a network error (still validated token) is out of scope here.
        if (storedUser) {
          setStatus("authenticated"); // offline: trust cache
        } else {
          persist(null, null);
          setToken(null);
          setUser(null);
          setStatus("anonymous");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback((payload: AuthPayload) => {
    persist(payload.token, payload.user);
    setToken(payload.token);
    setUser(payload.user);
    setStatus("authenticated");
  }, []);

  const register = useCallback(
    async (input: RegisterInput) => {
      const payload = await api.auth.register(input);
      signIn(payload);
      return payload.user;
    },
    [signIn],
  );

  const login = useCallback(
    async (input: LoginInput) => {
      const payload = await api.auth.login(input);
      signIn(payload);
      return payload.user;
    },
    [signIn],
  );

  const signOut = useCallback(() => {
    persist(null, null);
    setToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  const refresh = useCallback(async () => {
    if (!getStoredToken()) return;
    const fresh = await api.auth.me();
    setUser(fresh);
    setStatus("authenticated");
    persist(getStoredToken(), fresh);
  }, []);

  const updateUser = useCallback((patch: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      persist(getStoredToken(), next);
      return next;
    });
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      user,
      token,
      signIn,
      register,
      login,
      signOut,
      refresh,
      updateUser,
    }),
    [status, user, token, signIn, register, login, signOut, refresh, updateUser],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

/** Access the current session. Must be used under <SessionProvider>. */
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within a <SessionProvider>");
  }
  return ctx;
}
