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
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Left green-emerald facet */}
        <path
          d="M14.2 5.2L4.2 22.4C3.6 23.4 3.6 24.6 4.2 25.6L8.4 32.2H15.4L19.6 14.2L14.2 5.2Z"
          fill="#10B981"
        />
        {/* Top/Right Google Drive blue facet */}
        <path
          d="M14.2 5.2H21.8C22.9 5.2 23.9 5.8 24.5 6.8L31.8 19.6H22.2L14.2 5.2Z"
          fill="#2563EB"
        />
        {/* Bottom amber facet */}
        <path
          d="M8.4 32.2L13.1 24.2H31.8L27.9 30.8C27.3 31.7 26.3 32.2 25.2 32.2H8.4Z"
          fill="#F59E0B"
        />
        {/* Center dark depth notch */}
        <path d="M13.1 24.2L18 15.8L22.9 24.2H13.1Z" fill="#0F172A" fillOpacity="0.18" />
      </svg>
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
