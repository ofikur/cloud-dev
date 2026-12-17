"use client";

import { create } from "zustand";

export type ToastVariant = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  title?: string;
}

interface ToastStoreState {
  toasts: ToastItem[];
  push: (variant: ToastVariant, message: string, title?: string, durationMs?: number) => string;
  dismiss: (id: string) => void;
}

const timerMap = new Map<string, ReturnType<typeof setTimeout>>();

export const useToastStore = create<ToastStoreState>((set) => ({
  toasts: [],
  push: (variant, message, title, durationMs) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nextToast: ToastItem = { id, variant, message, title };

    set((state) => ({
      // Keep at most 3 concurrent notifications so screen stays uncluttered
      toasts: [...state.toasts.slice(-2), nextToast],
    }));

    const timeout = durationMs ?? (variant === "error" ? 6000 : variant === "info" ? 2800 : 4000);
    const timer = setTimeout(() => {
      timerMap.delete(id);
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, timeout);
    timerMap.set(id, timer);

    return id;
  },
  dismiss: (id) => {
    const timer = timerMap.get(id);
    if (timer) {
      clearTimeout(timer);
      timerMap.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));

export const toast = {
  success: (message: string, title?: string) =>
    useToastStore.getState().push("success", message, title, 4000),
  error: (message: string, title?: string) =>
    useToastStore.getState().push("error", message, title, 6000),
  info: (message: string, title?: string) =>
    useToastStore.getState().push("info", message, title, 2800),
};
