"use client";

/**
 * The viewer's social graph, derived entirely from lobbies.
 *
 * There is no user-search or friends endpoint (see the gap note in the social
 * README), so "people you can call out" is reconstructed as "people you have
 * shared a lobby with". `GET /lobbies` returns every lobby, which we filter to
 * the ones the viewer holds a seat in.
 */

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Lobby } from "@/lib/types";
import {
  computeRivalries,
  computeStreak,
  EMPTY_STREAK,
  type Rivalry,
  type StreakSummary,
} from "./stats";

export interface SocialGraph {
  /** Every lobby the viewer holds (or held) a seat in. Null while loading. */
  lobbies: Lobby[] | null;
  rivalries: Rivalry[];
  streak: StreakSummary;
  error: string | null;
  reload: () => void;
}

export function useSocialGraph(
  userId: string | undefined,
  enabled = true,
): SocialGraph {
  const [lobbies, setLobbies] = useState<Lobby[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => {
    setLobbies(null);
    setError(null);
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !userId) return;
    let cancelled = false;

    api.lobbies
      .list()
      .then((all) => {
        if (cancelled) return;
        setLobbies(all.filter((l) => l.members.some((m) => m.userId === userId)));
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load your match history.",
        );
        setLobbies([]);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, enabled, nonce]);

  return {
    lobbies,
    rivalries: lobbies && userId ? computeRivalries(lobbies, userId) : [],
    streak: lobbies && userId ? computeStreak(lobbies, userId) : EMPTY_STREAK,
    error,
    reload,
  };
}
