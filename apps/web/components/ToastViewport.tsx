"use client";

import { FiAlertCircle, FiCheckCircle, FiInfo, FiX } from "react-icons/fi";

import { useToastStore } from "@/lib/toastStore";

export default function ToastViewport() {
  const { toasts, dismiss } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifikasi aktivitas"
      className="pointer-events-none fixed bottom-20 left-3 right-3 z-50 flex flex-col gap-2 sm:left-4 sm:right-auto sm:w-full sm:max-w-sm lg:bottom-6 lg:left-6"
    >
      {toasts.map((item) => {
        const icon =
          item.variant === "success" ? (
            <FiCheckCircle
              size={18}
              className="mt-0.5 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
          ) : item.variant === "error" ? (
            <FiAlertCircle
              size={18}
              className="mt-0.5 shrink-0 text-red-400"
              aria-hidden="true"
            />
          ) : (
            <FiInfo
              size={18}
              className="mt-0.5 shrink-0 text-sky-400"
              aria-hidden="true"
            />
          );

        return (
          <div
            key={item.id}
            role={item.variant === "error" ? "alert" : "status"}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-neutral-800 bg-[#202124] px-4 py-3 text-sm text-white shadow-xl dark:border-neutral-700 dark:bg-[#28292c]"
          >
            {icon}
            <div className="min-w-0 flex-1">
              {item.title && (
                <p className="text-xs font-semibold text-neutral-200">
                  {item.title}
                </p>
              )}
              <p className="break-words text-xs leading-relaxed text-neutral-100">
                {item.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Tutup notifikasi"
              className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <FiX size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
