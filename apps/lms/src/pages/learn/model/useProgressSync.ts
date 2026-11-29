import { useEffect } from "react";
import { api, getAccessToken } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthContext";
import { useLearnProgress } from "./curriculum";

/** Mirrors the server's checks, so one odd local id cannot fail a whole batch. */
const LESSON_ID_RE = /^[a-z0-9-]{3,80}$/;
const MAX_IDS = 300;

interface ProgressResponse {
  lessons: { lessonId: string; completedAt: string }[];
}

/**
 * Background sync of lesson progress. Local storage stays the source of truth:
 * every failure here (offline, signed out, server down) is ignored and retried
 * on the next completion or sign-in. Mount once.
 */
export function useProgressSync() {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    // No token means the dev bypass user or a guest: nothing to sync with.
    if (!userId || !getAccessToken()) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const synced = new Set<string>(); // ids the server is known to hold

    const remember = (data: ProgressResponse) => {
      const ids = (data?.lessons ?? []).map((l) => l.lessonId);
      ids.forEach((id) => synced.add(id));
      return ids;
    };

    const push = async () => {
      const local = useLearnProgress.getState().byUser[userId] ?? [];
      const pending = local.filter((id) => !synced.has(id) && LESSON_ID_RE.test(id)).slice(0, MAX_IDS);
      if (pending.length === 0) return;
      try {
        const { data } = await api.put<ProgressResponse>("/progress/me", { lessonIds: pending });
        remember(data);
      } catch {
        /* fails soft: retried on the next change */
      }
    };

    (async () => {
      try {
        const { data } = await api.get<ProgressResponse>("/progress/me");
        if (cancelled) return;
        useLearnProgress.getState().merge(userId, remember(data));
      } catch {
        /* fails soft: local progress still works */
      }
      if (!cancelled) void push();
    })();

    const unsubscribe = useLearnProgress.subscribe((state, prev) => {
      if (state.byUser[userId] === prev.byUser[userId]) return;
      clearTimeout(timer);
      timer = setTimeout(() => void push(), 1500);
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [userId]);
}
