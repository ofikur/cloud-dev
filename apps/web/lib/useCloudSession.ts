"use client";

import { useCallback, useEffect } from "react";
import { create } from "zustand";
import { AccessRequestItem, CloudUser } from "@ofikur-cloud/shared";

interface MeResponse {
  authenticated: boolean;
  invited?: boolean;
  identity?: {
    email: string;
    name: string | null;
    avatarUrl: string | null;
  };
  user: CloudUser | null;
  pendingTransfers?: number;
  adminPendingAlerts?: number;
  accessRequest?: AccessRequestItem | null;
}

interface CloudSessionStore {
  data: MeResponse | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
  fetchSession: (force?: boolean) => Promise<void>;
  resetSession: () => void;
}

let inFlightPromise: Promise<void> | null = null;
let lastFetchedAt = 0;

export const useCloudSessionStore = create<CloudSessionStore>((set, get) => ({
  data: null,
  initialized: false,
  loading: true,
  error: null,
  fetchSession: async (force = false) => {
    const now = Date.now();
    const { initialized } = get();
    if (!force && initialized && now - lastFetchedAt < 10_000) {
      return;
    }
    if (inFlightPromise) {
      return inFlightPromise;
    }

    // Only show blocking loading spinner on the very first uninitialized load
    if (!initialized) {
      set({ loading: true, error: null });
    }

    inFlightPromise = (async () => {
      try {
        const res = await fetch("/api/me", { cache: "no-store" });
        if (!res.ok) {
          throw new Error("Gagal memeriksa sesi pengguna.");
        }
        const json = (await res.json()) as MeResponse;
        lastFetchedAt = Date.now();
        set({
          data: json,
          initialized: true,
          loading: false,
          error: null,
        });
      } catch (err) {
        set({
          loading: false,
          error: !get().initialized
            ? err instanceof Error
              ? err.message
              : "Terjadi kesalahan."
            : null,
        });
      } finally {
        inFlightPromise = null;
      }
    })();

    return inFlightPromise;
  },
  resetSession: () => {
    lastFetchedAt = 0;
    set({ data: null, initialized: false, loading: true, error: null });
  },
}));

export function useCloudSession() {
  const { data, loading, error, fetchSession } = useCloudSessionStore();

  useEffect(() => {
    void fetchSession(false);
  }, [fetchSession]);

  const refresh = useCallback(() => {
    return fetchSession(true);
  }, [fetchSession]);

  return {
    loading,
    error,
    authenticated: Boolean(data?.authenticated),
    invited: Boolean(data?.user),
    identity: data?.identity ?? null,
    user: data?.user ?? null,
    pendingTransfers: data?.pendingTransfers ?? 0,
    adminPendingAlerts: data?.adminPendingAlerts ?? 0,
    accessRequest: data?.accessRequest ?? null,
    refresh,
  };
}
