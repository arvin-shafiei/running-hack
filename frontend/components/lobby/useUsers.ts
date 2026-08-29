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
  const inFlight = useRef<Set<string>>(new Set());
  // Ids already resolved (or known-missing). Written only from effects, so it
  // never counts as a render-time ref access.
  const resolvedRef = useRef<Set<string>>(new Set(seed ? [seed.id] : []));

  const unique = Array.from(new Set(ids.filter((id): id is string => Boolean(id))));
  const key = unique.slice().sort().join(",");

  // Keep the seed fresh if it changes identity (e.g. after a wallet refresh).
  // The initial seed is already in state, so only a genuine change writes here.
  const seededRef = useRef(seed);
  useEffect(() => {
    if (!seed || seededRef.current === seed) return;
    seededRef.current = seed;
    resolvedRef.current.add(seed.id);
    setUsers((prev) => ({ ...prev, [seed.id]: seed }));
  }, [seed]);

  useEffect(() => {
    // `key` is the sorted id set; re-deriving the list here keeps the effect
    // free of render-time reads.
    const wanted = key ? key.split(",") : [];
    const missing = wanted.filter(
      (id) => !resolvedRef.current.has(id) && !inFlight.current.has(id),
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
      for (const [id, user] of entries) if (user) resolvedRef.current.add(id);
      setUsers((prev) => {
        const next = { ...prev };
        for (const [id, user] of entries) if (user) next[id] = user;
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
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
