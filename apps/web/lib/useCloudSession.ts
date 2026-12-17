"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudUser } from "@ofikur-cloud/shared";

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
}

export function useCloudSession() {
  const [data, setData] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Gagal memeriksa sesi pengguna.");
      }
      const json = (await res.json()) as MeResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    loading,
    error,
    authenticated: Boolean(data?.authenticated),
    invited: Boolean(data?.user),
    identity: data?.identity ?? null,
    user: data?.user ?? null,
    pendingTransfers: data?.pendingTransfers ?? 0,
    refresh,
  };
}
