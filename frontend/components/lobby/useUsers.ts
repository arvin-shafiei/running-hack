"use client";

/**
 * Resolve users by id into a lookup map. Lobby memberships and verifications
 * carry only `userId`s, so screens that show names/avatars use this hook to
 * hydrate them (best-effort — failures are swallowed and simply omitted).
 *
 * `seed` lets a caller pre-populate the map (e.g. the signed-in user, already
 * in the session) so it never needs re-fetching.
 */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";

export function useUsers(
  ids: Array<string | undefined | null>,
  seed?: User | null,
): Record<string, User> {
  const [users, setUsers] = useState<Record<string, User>>(() =>
    seed ? { [seed.id]: seed } : {},
  );
  const usersRef = useRef(users);
  usersRef.current = users;
  const inFlight = useRef<Set<string>>(new Set());

  const unique = Array.from(new Set(ids.filter((id): id is string => Boolean(id))));
  const key = unique.slice().sort().join(",");

  // Keep the seed fresh if it changes identity (e.g. after a wallet refresh).
  useEffect(() => {
    if (!seed) return;
    setUsers((prev) => ({ ...prev, [seed.id]: seed }));
  }, [seed]);

  useEffect(() => {
    const missing = unique.filter(
      (id) => !usersRef.current[id] && !inFlight.current.has(id),
    );
    if (missing.length === 0) return;

    missing.forEach((id) => inFlight.current.add(id));
    let cancelled = false;

    Promise.all(
      missing.map(async (id) => {
        try {
          return [id, await api.users.get(id)] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ).then((entries) => {
      missing.forEach((id) => inFlight.current.delete(id));
      if (cancelled) return;
      setUsers((prev) => {
        const next = { ...prev };
        for (const [id, user] of entries) if (user) next[id] = user;
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
    // `key` captures the set of ids; usersRef reads the latest map safely.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return users;
}

/** A friendly display name for a possibly-unresolved user id. */
export function displayNameFor(
  users: Record<string, User>,
  userId: string,
): string {
  return users[userId]?.displayName ?? `Player ${userId.slice(0, 4)}`;
}
