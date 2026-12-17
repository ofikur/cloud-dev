"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import {
  FiClock,
  FiCloud,
  FiFolderPlus,
  FiHardDrive,
  FiHash,
  FiHome,
  FiImage,
  FiInbox,
  FiLogOut,
  FiMenu,
  FiMoon,
  FiPlus,
  FiSearch,
  FiShield,
  FiSun,
  FiTrash2,
  FiUpload,
  FiX,
} from "react-icons/fi";

import CloudODevLogo from "./CloudODevLogo";
import Modal from "./Modal";
import { useThemeMode } from "./Providers";
import UploadQueueDrawer from "./UploadQueueDrawer";
import { formatBytes } from "@/lib/format";
import { useUploadStore } from "@/lib/uploadStore";
import { useCloudSession, useCloudSessionStore } from "@/lib/useCloudSession";

interface AppShellProps {
  children: React.ReactNode;
  activeFolderId?: string | null;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  onNewFolder?: () => void;
  noPadding?: boolean;
}

function ProfileAvatar({
  avatarUrl,
  name,
  email,
  sizeClass = "h-8 w-8",
}: {
  avatarUrl: string | null | undefined;
  name: string | null | undefined;
  email: string;
  sizeClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initialLetter = (name || email || "U").charAt(0).toUpperCase();

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name || email}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-neutral-300 dark:ring-neutral-700`}
      />
    );
  }

  return (
    <span
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white`}
    >
      {initialLetter}
    </span>
  );
}

export default function AppShell({
  children,
  activeFolderId = null,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Telusuri di CloudODev",
  onNewFolder,
  noPadding = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const newMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [mobileNewSheetOpen, setMobileNewSheetOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");

  const { theme, toggleTheme } = useThemeMode();
  const { enqueueFiles } = useUploadStore();
  const {
    loading,
    error,
    authenticated,
    invited,
    identity,
    user,
    pendingTransfers,
    adminPendingAlerts,
    refresh,
  } = useCloudSession();
  const resetSession = useCloudSessionStore((s) => s.resetSession);

  useEffect(() => {
    if (loading) return;
    if (!authenticated) {
      router.replace("/login");
    } else if (!invited) {
      router.replace("/invite");
    }
  }, [authenticated, invited, loading, router]);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setMobileNewSheetOpen(false);
    setProfileMenuOpen(false);
    setNewMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!newMenuOpen && !profileMenuOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (
        newMenuOpen &&
        newMenuRef.current &&
        !newMenuRef.current.contains(ev.target as Node)
      ) {
        setNewMenuOpen(false);
      }
      if (
        profileMenuOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(ev.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [newMenuOpen, profileMenuOpen]);

  if (loading && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafd] p-6 dark:bg-[#1b1b1d]">
        <div className="flex flex-col items-center gap-3">
          <CloudODevLogo size="lg" />
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Memuat ruang CloudODev Anda...
          </p>
        </div>
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f8fafd] p-6 text-center dark:bg-[#1b1b1d]">
        <p className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
        <button
          type="button"
          onClick={refresh}
          className="min-h-[44px] rounded-full border border-neutral-300 bg-white px-5 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#28292c] dark:text-neutral-100 dark:hover:bg-neutral-800"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const handleSignOut = () => {
    resetSession();
    void signOut({ callbackUrl: "/login" });
  };

  if (!user.is_active) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8fafd] px-4 py-10 text-neutral-900 dark:bg-[#131314] dark:text-neutral-100">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-900/50 dark:bg-[#1b1b1d] sm:p-8">
          <div className="flex justify-center">
            <CloudODevLogo size="md" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-semibold text-red-700 dark:text-red-400">
              Akun Anda Dibanned
            </h1>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              Akses akun <strong>{user.email}</strong> telah dibekukan oleh admin.
            </p>
            {user.ban_reason && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                Alasan: {user.ban_reason}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            <FiLogOut size={15} />
            <span>Keluar dari Akun</span>
          </button>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            <Link href="/terms" className="hover:underline">
              Ketentuan Layanan
            </Link>{" "}
            ·{" "}
            <Link href="/privacy" className="hover:underline">
              Kebijakan Privasi
            </Link>
          </p>
        </div>
      </main>
    );
  }

  const avatarSrc = user.avatar_url || identity?.avatarUrl || null;

  // Mobile bottom navigation holds only the 4 primary content tabs (zero duplication with side drawer)
  const mobileBottomItems = [
    { href: "/home", label: "Beranda", icon: FiHome, badge: 0 },
    { href: "/channels", label: "Channel", icon: FiHash, badge: 0 },
    {
      href: "/transfers",
      label: "Kiriman",
      icon: FiInbox,
      badge: pendingTransfers,
    },
    { href: "/drive", label: "Drive", icon: FiHardDrive, badge: 0 },
  ];

  // Mobile side drawer holds ONLY secondary destinations & settings ("Terbaru" is rendered above Upload file)
  const mobileDrawerItems = [
    { href: "/photos", label: "Foto", icon: FiImage, badge: 0 },
    { href: "/trash", label: "Sampah", icon: FiTrash2, badge: 0 },
    ...(user.role === "admin"
      ? [
          {
            href: "/admin",
            label: "Admin & Undangan",
            icon: FiShield,
            badge: adminPendingAlerts,
          },
        ]
      : []),
  ];

  // Desktop left rail holds all navigation destinations in Google Drive order
  const desktopNavItems = [
    { href: "/home", label: "Beranda", icon: FiHome, badge: 0 },
    { href: "/drive", label: "Drive Saya", icon: FiHardDrive, badge: 0 },
    { href: "/channels", label: "Channel Publik", icon: FiHash, badge: 0 },
    {
      href: "/transfers",
      label: "Kiriman",
      icon: FiInbox,
      badge: pendingTransfers,
    },
    { href: "/recent", label: "Terbaru", icon: FiClock, badge: 0 },
    { href: "/photos", label: "Foto", icon: FiImage, badge: 0 },
    { href: "/trash", label: "Sampah", icon: FiTrash2, badge: 0 },
    ...(user.role === "admin"
      ? [
          {
            href: "/admin",
            label: "Admin",
            icon: FiShield,
            badge: adminPendingAlerts,
          },
        ]
      : []),
  ];

  const usedPercent =
    user.quota_bytes > 0
      ? Math.min(100, Math.round((user.used_bytes / user.quota_bytes) * 100))
      : 0;

  const currentSearch =
    searchValue !== undefined ? searchValue : localSearch;

  const handleSearchInput = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val);
    } else {
      setLocalSearch(val);
    }
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSearchChange) {
      const cleaned = localSearch.trim();
      router.push(
        cleaned ? `/drive?q=${encodeURIComponent(cleaned)}` : "/drive",
      );
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    if (picked.length > 0) {
      enqueueFiles(picked, activeFolderId);
      event.target.value = "";
    }
  };

  const handleTriggerNewFolder = () => {
    setNewMenuOpen(false);
    setMobileDrawerOpen(false);
    setMobileNewSheetOpen(false);
    if (onNewFolder) {
      onNewFolder();
    } else {
      router.push("/drive?newFolder=1");
    }
  };

  const hideMobileFab = pathname.startsWith("/channels");

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#f8fafd] text-neutral-900 dark:bg-[#1b1b1d] dark:text-neutral-100">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Mobile Header — 3 separate controls ([☰]  ( Search Pill )  [Avatar]) matching Drive Mobile */}
      <header className="sticky top-0 z-30 flex items-center gap-2.5 bg-[#f8fafd] px-3 py-2.5 dark:bg-[#1b1b1d] lg:hidden">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Buka menu samping"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          <FiMenu size={21} />
        </button>

        <form
          onSubmit={handleGlobalSearchSubmit}
          className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-[#e9eef6] px-4 focus-within:ring-1 focus-within:ring-neutral-300 dark:bg-[#28292c] dark:focus-within:ring-neutral-700"
        >
          <FiSearch
            size={16}
            className="shrink-0 text-neutral-600 dark:text-neutral-400"
          />
          <input
            type="search"
            value={currentSearch}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder={searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-600 focus:outline-none dark:text-neutral-100 dark:placeholder:text-neutral-400"
          />
          {currentSearch && (
            <button
              type="button"
              onClick={() => handleSearchInput("")}
              aria-label="Bersihkan pencarian"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-700"
            >
              <FiX size={15} />
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={() => setProfileMenuOpen((v) => !v)}
          aria-label="Profil akun Google"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-neutral-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-neutral-800"
        >
          <ProfileAvatar
            avatarUrl={avatarSrc}
            name={user.name}
            email={user.email}
            sizeClass="h-9 w-9"
          />
        </button>
      </header>

      {/* Mobile Slide-Out Drawer — Strictly Non-Bottom Utilities (Sampah, Admin, Upload, Theme, Storage) */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/50 lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 max-w-[82vw] flex-col justify-between bg-white p-4 shadow-2xl dark:bg-[#1e1f20]"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <CloudODevLogo size="md" />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Tutup menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <FiX size={18} />
                </button>
              </div>

              <nav aria-label="Menu samping mobile" className="space-y-1">
                <Link
                  href="/recent"
                  prefetch
                  className={`flex min-h-[44px] items-center gap-3 rounded-full px-4 text-sm font-medium ${
                    pathname === "/recent" || pathname.startsWith("/recent/")
                      ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                      : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                  }`}
                >
                  <FiClock size={17} />
                  <span>Terbaru</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-full px-4 text-left text-sm font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <FiUpload size={17} />
                  <span>Upload file</span>
                </button>

                {mobileDrawerItems.map((item) => {
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      className={`flex min-h-[44px] items-center justify-between gap-3 rounded-full px-4 text-sm font-medium ${
                        active
                          ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                          : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon size={17} />
                        <span>{item.label}</span>
                      </span>
                      {item.badge > 0 && (
                        <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-full px-4 text-left text-sm font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <span className="flex items-center gap-3">
                    {theme === "dark" ? <FiSun size={17} /> : <FiMoon size={17} />}
                    <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
                  </span>
                </button>
              </nav>

              <div className="border-t border-neutral-200 px-3 pt-4 dark:border-neutral-800">
                <div className="mb-2 flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  <FiCloud size={15} />
                  <span>Penyimpanan ({usedPercent}%)</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
                    style={{ width: `${usedPercent}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                  {formatBytes(user.used_bytes)} dari {formatBytes(user.quota_bytes)} telah digunakan
                </p>
              </div>
            </div>

            <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ProfileAvatar
                    avatarUrl={avatarSrc}
                    name={user.name}
                    email={user.email}
                    sizeClass="h-9 w-9"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">
                      {user.name || user.email}
                    </p>
                    <p className="truncate text-[11px] text-neutral-500">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Keluar akun"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                >
                  <FiLogOut size={16} />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Profile Popover (Shared on Mobile & Desktop) */}
      {profileMenuOpen && (
        <div
          ref={profileMenuRef}
          className="fixed right-3 top-16 z-50 w-72 rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl dark:border-neutral-700 dark:bg-[#28292c] lg:right-5"
        >
          <div className="flex items-center gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-700">
            <ProfileAvatar
              avatarUrl={avatarSrc}
              name={user.name}
              email={user.email}
              sizeClass="h-11 w-11"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {user.name || "Pengguna CloudODev"}
              </p>
              <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                {user.email}
              </p>
            </div>
          </div>

          <div className="my-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
              <span>Penyimpanan terpakai</span>
              <span>{usedPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
              <div
                className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
                style={{ width: `${usedPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {formatBytes(user.used_bytes)} dari {formatBytes(user.quota_bytes)}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-600 dark:bg-[#1e1f20] dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            <FiLogOut size={14} />
            <span>Keluar dari Akun Google</span>
          </button>
        </div>
      )}

      {/* Full-Width Desktop Shell */}
      <div className="flex min-h-[calc(100vh-68px)] w-full flex-col lg:min-h-screen lg:flex-row">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:px-3.5 lg:py-3.5">
          <div>
            <div className="mb-4 flex h-11 items-center px-2">
              <Link
                href="/home"
                prefetch
                className="rounded-xl px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <CloudODevLogo size="md" />
              </Link>
            </div>

            <div ref={newMenuRef} className="relative mb-4">
              <button
                type="button"
                onClick={() => setNewMenuOpen((prev) => !prev)}
                className="inline-flex min-h-[52px] items-center gap-3 rounded-2xl border border-neutral-200/90 bg-white px-5 py-3 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-blue-50/40 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700/80 dark:bg-[#28292c] dark:text-neutral-100 dark:hover:bg-[#333539]"
              >
                <FiPlus size={20} className="text-blue-600 dark:text-blue-400" />
                <span>Baru</span>
              </button>

              {newMenuOpen && (
                <div className="absolute left-0 top-14 z-40 w-60 rounded-2xl border border-neutral-200 bg-white py-2 shadow-xl dark:border-neutral-700 dark:bg-[#28292c]">
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-sm text-neutral-800 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-700/70"
                  >
                    <FiUpload size={16} className="text-neutral-600 dark:text-neutral-300" />
                    <span>Upload file</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTriggerNewFolder}
                    className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-sm text-neutral-800 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-700/70"
                  >
                    <FiFolderPlus size={16} className="text-neutral-600 dark:text-neutral-300" />
                    <span>Folder baru</span>
                  </button>
                  <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      router.push("/channels?create=1");
                    }}
                    className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-sm text-neutral-800 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-700/70"
                  >
                    <FiHash size={16} className="text-blue-600 dark:text-blue-400" />
                    <span>Buat channel publik</span>
                  </button>
                </div>
              )}
            </div>

            <nav aria-label="Navigasi utama" className="space-y-1">
              {desktopNavItems.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    className={`flex min-h-[40px] items-center justify-between rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      active
                        ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                        : "text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-neutral-800/80"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon size={17} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${
                          item.href === "/admin" ? "bg-amber-500" : "bg-blue-600"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-5 px-4 pt-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                <FiCloud size={15} />
                <span>Penyimpanan ({usedPercent}%)</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-400"
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                {formatBytes(user.used_bytes)} dari {formatBytes(user.quota_bytes)} terpakai
              </p>
            </div>
          </div>

          <div className="border-t border-neutral-200/80 pt-3 dark:border-neutral-800">
            <div className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <ProfileAvatar
                  avatarUrl={avatarSrc}
                  name={user.name}
                  email={user.email}
                  sizeClass="h-8 w-8"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    {user.name || user.email}
                  </p>
                  <p className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Keluar akun"
                aria-label="Keluar akun"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                <FiLogOut size={15} />
              </button>
            </div>
          </div>
        </aside>

        {/* Right Full-Width Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Desktop Top Drive Search & Profile Bar (flush left & right with main panel below) */}
          <header className="hidden h-16 shrink-0 items-center justify-between gap-4 pl-0 pr-3.5 lg:flex">
            <form
              onSubmit={handleGlobalSearchSubmit}
              className="flex h-11 w-full max-w-2xl items-center gap-2.5 rounded-full bg-[#e9eef6] px-4 transition focus-within:bg-white focus-within:shadow focus-within:ring-1 focus-within:ring-neutral-300 dark:bg-[#28292c] dark:focus-within:bg-[#1f2023] dark:focus-within:ring-neutral-700"
            >
              <FiSearch
                size={18}
                className="shrink-0 text-neutral-600 dark:text-neutral-400"
              />
              <input
                type="search"
                value={currentSearch}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-sm text-neutral-900 placeholder:text-neutral-600 focus:outline-none dark:text-neutral-100 dark:placeholder:text-neutral-400"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={() => handleSearchInput("")}
                  aria-label="Bersihkan pencarian"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200/80 dark:text-neutral-400 dark:hover:bg-neutral-700"
                >
                  <FiX size={15} />
                </button>
              )}
            </form>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
                }
                title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                {theme === "dark" ? <FiSun size={18} /> : <FiMoon size={18} />}
              </button>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-label="Profil Google Anda"
                className="inline-flex items-center gap-2 rounded-full border border-neutral-200/90 bg-white p-1 pr-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#28292c] dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                <ProfileAvatar
                  avatarUrl={avatarSrc}
                  name={user.name}
                  email={user.email}
                  sizeClass="h-8 w-8"
                />
                <span className="hidden max-w-[140px] truncate md:inline">
                  {user.name || user.email}
                </span>
              </button>
            </div>
          </header>

          {/* Main Rounded Workspace Canvas */}
          <main
            className={`min-w-0 flex-1 bg-white dark:bg-[#131314] lg:mb-3.5 lg:mr-3.5 lg:rounded-2xl lg:border lg:border-neutral-200/80 dark:lg:border-neutral-800/90 ${
              noPadding
                ? "flex flex-col overflow-hidden pb-16 lg:pb-0"
                : "px-3.5 py-3.5 pb-24 lg:px-6 lg:py-5 lg:pb-6"
            }`}
          >
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Floating '+' Button (100% Google Drive Style) */}
      {!hideMobileFab && (
        <button
          type="button"
          onClick={() => setMobileNewSheetOpen(true)}
          aria-label="Buat baru atau upload"
          className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c2e7ff] text-[#001d35] shadow-lg transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-[#004a77] dark:text-[#c2e7ff] lg:hidden"
        >
          <FiPlus size={24} />
        </button>
      )}

      {/* Mobile '+ Baru' Action Sheet */}
      <Modal
        open={mobileNewSheetOpen}
        onClose={() => setMobileNewSheetOpen(false)}
        title="Buat Baru"
      >
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setMobileNewSheetOpen(false);
              fileInputRef.current?.click();
            }}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <FiUpload size={18} className="text-blue-600 dark:text-blue-400" />
            <span>Upload file</span>
          </button>
          <button
            type="button"
            onClick={handleTriggerNewFolder}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <FiFolderPlus size={18} className="text-neutral-700 dark:text-neutral-300" />
            <span>Folder baru</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNewSheetOpen(false);
              router.push("/channels?create=1");
            }}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <FiHash size={18} className="text-blue-600 dark:text-blue-400" />
            <span>Buat channel publik</span>
          </button>
        </div>
      </Modal>

      {/* Mobile Bottom Navigation — Strictly 4 Primary Tabs (No Drawer Duplicates!) */}
      <nav
        aria-label="Navigasi mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-neutral-200 bg-white px-2 py-1 dark:border-neutral-800 dark:bg-[#1b1b1d] lg:hidden"
      >
        {mobileBottomItems.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              className="relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span
                className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${
                  active
                    ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                    : "text-neutral-600 dark:text-neutral-400"
                }`}
              >
                <Icon size={17} />
              </span>
              <span
                className={
                  active
                    ? "font-semibold text-neutral-900 dark:text-neutral-100"
                    : "text-neutral-600 dark:text-neutral-400"
                }
              >
                {item.label}
              </span>
              {item.badge > 0 && (
                <span className="absolute right-4 top-0.5 rounded-full bg-blue-600 px-1.5 text-[10px] font-semibold text-white">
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
