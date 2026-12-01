"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// Appels à l'API du back-office depuis les écrans (cookie de session httpOnly, même origine).
// La sécurité réelle est côté API : chaque route vérifie le rôle.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(`/api${path}`, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Erreur ${res.status}`);
  return data as T;
}

/** Charge une ressource ; `reload()` la recharge. Une 401/403 renvoie vers la connexion. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const reload = useCallback(async () => {
    if (path === null) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }, [path, router]);

  useEffect(() => {
    // Chargement initial et à chaque changement de chemin.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Flux temps réel (SSE). Le navigateur reconnecte seul en cas de coupure. */
export function useEventStream(onEvent: (event: { type: string } & Record<string, unknown>) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => {
    const source = new EventSource("/api/stream");
    const types = ["machine_state", "reservation_changed", "alert_created", "command_changed", "notification"];
    const listener = (e: MessageEvent) => handler.current(JSON.parse(e.data));
    types.forEach((t) => source.addEventListener(t, listener));
    return () => source.close();
  }, []);
}
