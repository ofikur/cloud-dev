"use client";

interface CloudODevLogoProps {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
}

export default function CloudODevLogo({
  size = "md",
  showSubtitle = false,
}: CloudODevLogoProps) {
  const iconSize = size === "sm" ? 26 : size === "lg" ? 36 : 30;
  const textSize =
    size === "sm"
      ? "text-base"
      : size === "lg"
        ? "text-xl"
        : "text-lg";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt=""
        width={iconSize}
        height={iconSize}
        className="shrink-0 object-contain"
        aria-hidden="true"
      />
      <span className="min-w-0">
        <span
          className={`block font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 ${textSize}`}
        >
          Cloud<span className="text-blue-600 dark:text-blue-400">ODev</span>
        </span>
        {showSubtitle && (
          <span className="block text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
            cloud.ofikur.dev
          </span>
        )}
      </span>
    </span>
  );
}
