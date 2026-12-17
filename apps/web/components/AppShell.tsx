"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useRef } from "react";
import {
  FiFolder,
  FiImage,
  FiInbox,
  FiLogOut,
  FiMoon,
  FiShield,
  FiSun,
  FiTrash2,
  FiUpload,
} from "react-icons/fi";

import { useThemeMode } from "./Providers";
import UploadQueueDrawer from "./UploadQueueDrawer";
import { formatBytes } from "@/lib/format";
import { useUploadStore } from "@/lib/uploadStore";
import { useCloudSession } from "@/lib/useCloudSession";

interface AppShellProps {
  children: React.ReactNode;
  activeFolderId?: string | null;
}

export default function AppShell({ children, activeFolderId = null }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { theme, toggleTheme } = useThemeMode();
  const { enqueueFiles } = useUploadStore();
  const {
    loading,
    error,
    authenticated,
    invited,
    user,
    pendingTransfers,
    refresh,
  } = useCloudSession();

  useEffect(() => {
    if (loading) return;
    if (!authenticated) {
      router.replace("/login");
    } else if (!invited) {
      router.replace("/invite");
    }
  }, [authenticated, invited, loading, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Memuat ruang cloud Anda...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
        <button
          type="button"
          onClick={refresh}
          className="min-h-[44px] rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#18181b] dark:text-neutral-100 dark:hover:bg-neutral-800"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const navItems = [
    { href: "/drive", label: "Drive", icon: FiFolder, badge: 0 },
    { href: "/photos", label: "Foto", icon: FiImage, badge: 0 },
    {
      href: "/transfers",
      label: "Kiriman",
      icon: FiInbox,
      badge: pendingTransfers,
    },
    { href: "/trash", label: "Sampah", icon: FiTrash2, badge: 0 },
  ];

  if (user.role === "admin") {
    navItems.push({
      href: "/admin",
      label: "Admin",
      icon: FiShield,
      badge: 0,
    });
  }

  const usedPercent =
    user.quota_bytes > 0
      ? Math.min(100, Math.round((user.used_bytes / user.quota_bytes) * 100))
      : 0;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    if (picked.length > 0) {
      enqueueFiles(picked, activeFolderId);
      event.target.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 dark:bg-[#121212] dark:text-neutral-100">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-[#18181b] lg:hidden">
        <Link
          href="/drive"
          className="text-base font-semibold tracking-tight text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-100"
        >
          cloud.ofikur.dev
        </Link>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <FiUpload size={16} />
            <span>Upload</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {theme === "dark" ? <FiSun size={18} /> : <FiMoon size={18} />}
          </button>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            aria-label="Keluar akun"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <FiLogOut size={18} />
          </button>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-neutral-200 lg:bg-white lg:p-5 dark:lg:border-neutral-800 dark:lg:bg-[#18181b]">
          <div>
            <div className="mb-6 flex items-center justify-between gap-2">
              <Link
                href="/drive"
                className="text-base font-semibold tracking-tight text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-100"
              >
                cloud.ofikur.dev
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                {theme === "dark" ? <FiSun size={16} /> : <FiMoon size={16} />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mb-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181b]"
            >
              <FiUpload size={16} />
              <span>Upload File</span>
            </button>

            <nav aria-label="Navigasi utama" className="space-y-1">
              {navItems.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      active
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400"
                        : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon size={17} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span className="rounded-md bg-blue-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-4 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
                <span>Penyimpanan</span>
                <span>{usedPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                <div
                  className="h-full bg-blue-600 dark:bg-blue-400"
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400">
                {formatBytes(user.used_bytes)} dari {formatBytes(user.quota_bytes)}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  {user.name || user.email}
                </p>
                <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/login" })}
                aria-label="Keluar akun"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                <FiLogOut size={16} />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace Content (bottom padding reserves space for fixed mobile nav) */}
        <main className="min-w-0 flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-neutral-200 bg-white px-2 py-1 dark:border-neutral-800 dark:bg-[#18181b] lg:hidden"
      >
        {navItems.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                active
                  ? "text-blue-700 dark:text-blue-400"
                  : "text-neutral-600 dark:text-neutral-400"
              }`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span className="absolute right-2 top-1 rounded-full bg-blue-600 px-1.5 text-[10px] font-semibold text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <UploadQueueDrawer />
    </div>
  );
}
