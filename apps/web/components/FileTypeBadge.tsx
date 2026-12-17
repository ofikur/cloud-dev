"use client";

import {
  FiArchive,
  FiCode,
  FiFile,
  FiFileText,
  FiFilm,
  FiImage,
  FiMusic,
} from "react-icons/fi";

interface FileTypeBadgeProps {
  name: string;
  mimeType: string;
  mediaKind: string;
  size?: "sm" | "md" | "lg";
}

export default function FileTypeBadge({
  name,
  mimeType,
  mediaKind,
  size = "sm",
}: FileTypeBadgeProps) {
  const lower = name.toLowerCase();
  const isPdf = mimeType === "application/pdf" || lower.endsWith(".pdf");
  const isSpreadsheet =
    /\.(xlsx|xls|csv|ods)$/.test(lower) ||
    mimeType.includes("spreadsheet") ||
    mimeType.includes("excel");
  const isDoc =
    /\.(docx|doc|odt|rtf|txt|md)$/.test(lower) ||
    mimeType.includes("wordprocessing") ||
    mimeType.startsWith("text/");
  const isArchive =
    /\.(zip|rar|7z|tar|gz)$/.test(lower) ||
    mimeType.includes("zip") ||
    mimeType.includes("compressed");
  const isCode = /\.(js|ts|tsx|jsx|py|json|html|css|sql|sh)$/.test(lower);

  let Icon = FiFile;
  let styleClass =
    "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300";

  if (mediaKind === "photo") {
    Icon = FiImage;
    styleClass =
      "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400";
  } else if (mediaKind === "video") {
    Icon = FiFilm;
    styleClass =
      "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400";
  } else if (mediaKind === "audio") {
    Icon = FiMusic;
    styleClass =
      "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400";
  } else if (isPdf) {
    Icon = FiFileText;
    styleClass =
      "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400";
  } else if (isSpreadsheet) {
    Icon = FiFileText;
    styleClass =
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400";
  } else if (isArchive) {
    Icon = FiArchive;
    styleClass =
      "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400";
  } else if (isCode) {
    Icon = FiCode;
    styleClass =
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400";
  } else if (isDoc) {
    Icon = FiFileText;
    styleClass =
      "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400";
  }

  const boxClass =
    size === "lg"
      ? "h-14 w-14 rounded-2xl"
      : size === "md"
        ? "h-10 w-10 rounded-xl"
        : "h-8 w-8 rounded-lg";
  const iconSize = size === "lg" ? 26 : size === "md" ? 18 : 15;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${boxClass} ${styleClass}`}
    >
      <Icon size={iconSize} />
    </span>
  );
}
