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
import { api, ApiError, setAuthToken, setUnauthorizedHandler } from "./api";
import type { AuthPayload, User } from "./types";

const TOKEN_KEY = "stakes.token";
const USER_KEY = "stakes.user";

export type SessionStatus = "loading" | "authenticated" | "anonymous";

/**
 * Credentials collected by the auth screens. These are a superset of the
 * `RegisterInput` / `LoginInput` transport types in `lib/types.ts` (owned by
 * BE): they additionally carry the `password` that real (hashed) auth needs.
 * Passing a value typed with the extra `password` field to
 * `api.auth.register` / `api.auth.login` is structurally valid (excess-property
 * checks only apply to object literals, not to typed values), and the password
 * is still sent on the wire — so this stays type-safe against the current
 * client while the backend reads the new field.
 */
export interface RegisterCredentials {
  email: string;
  displayName: string;
  password: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SessionContextValue {
  status: SessionStatus;
  user: User | null;
  token: string | null;
  /** Persist a { user, token } payload (e.g. from register/login). */
  signIn: (payload: AuthPayload) => void;
  /** Register (email + display name + password), persist the session, return user. */
  register: (input: RegisterCredentials) => Promise<User>;
  /** Log in with email + password, persist the session, and return the user. */
  login: (input: LoginCredentials) => Promise<User>;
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
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from storage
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
      .catch((err: unknown) => {
        if (cancelled) return;
        // A 401 means the token no longer resolves to a user — the account is
        // gone (the JSON store reseeds on restart, dropping runtime signups).
        // Trusting the cache there leaves the UI "signed in" while every write
        // fails, so only fall back to the cache when the API was unreachable.
        const rejected = err instanceof ApiError && err.isUnauthorized;
        if (storedUser && !rejected) {
          setStatus("authenticated"); // offline: trust cache
          return;
        }
        persist(null, null);
        setAuthToken(null);
        setToken(null);
        setUser(null);
        setStatus("anonymous");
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
    async (input: RegisterCredentials) => {
      const payload = await api.auth.register(
        input.email,
        input.displayName,
        input.password,
      );
      signIn(payload);
      return payload.user;
    },
    [signIn],
  );

  const login = useCallback(
    async (input: LoginCredentials) => {
      const payload = await api.auth.login(input.email, input.password);
      signIn(payload);
      return payload.user;
    },
    [signIn],
  );

  const signOut = useCallback(() => {
    persist(null, null);
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  // Any request rejected with 401 means the server no longer knows this token;
  // drop the session so the UI stops claiming to be signed in.
  useEffect(() => {
    setUnauthorizedHandler(signOut);
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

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
