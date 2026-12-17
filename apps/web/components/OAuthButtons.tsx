"use client";

import { getProviders, signIn } from "next-auth/react";
import { useEffect, useState } from "react";
import { FaGithub, FaGoogle } from "react-icons/fa";

interface OAuthButtonsProps {
  callbackUrl: string;
  verb?: string;
}

export default function OAuthButtons({
  callbackUrl,
  verb = "Masuk",
}: OAuthButtonsProps) {
  const [providerIds, setProviderIds] = useState<string[] | null>(null);

  useEffect(() => {
    void getProviders().then((res) => {
      setProviderIds(res ? Object.keys(res) : []);
    });
  }, []);

  if (providerIds === null) {
    return (
      <div className="space-y-3">
        <div className="h-[44px] w-full animate-pulse rounded-lg bg-neutral-200 dark:bg-neutral-800" />
      </div>
    );
  }

  if (providerIds.length === 0) {
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400">
        Belum ada provider OAuth yang dikonfigurasi di server.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {providerIds.includes("google") && (
        <button
          type="button"
          onClick={() => signIn("google", { callbackUrl })}
          className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181b]"
        >
          <FaGoogle size={16} />
          <span>{verb} dengan Google</span>
        </button>
      )}

      {providerIds.includes("github") && (
        <button
          type="button"
          onClick={() => signIn("github", { callbackUrl })}
          className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
        >
          <FaGithub size={16} />
          <span>{verb} dengan GitHub</span>
        </button>
      )}
    </div>
  );
}
