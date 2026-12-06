import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const numberFormatter = new Intl.NumberFormat("id-ID");

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

export function formatCompact(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${formatNumber(value / 1_000_000_000_000, 2)} T`;
  if (abs >= 1_000_000_000) return `${formatNumber(value / 1_000_000_000, 2)} M`;
  if (abs >= 1_000_000) return `${formatNumber(value / 1_000_000, digits)} Jt`;
  if (abs >= 1_000) return `${formatNumber(value / 1_000, digits)} Rb`;
  return formatNumber(value, 0);
}

export function formatTon(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${formatNumber(value / 1_000_000, 2)} juta ton`;
  if (abs >= 1_000) return `${formatNumber(value / 1_000, digits)} ribu ton`;
  return `${formatNumber(value, 0)} ton`;
}

export function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `Rp ${formatNumber(value / 1_000_000_000_000, 2)} T`;
  if (abs >= 1_000_000_000) return `Rp ${formatNumber(value / 1_000_000_000, 2)} M`;
  if (abs >= 1_000_000) return `Rp ${formatNumber(value / 1_000_000, 1)} Jt`;
  return `Rp ${formatNumber(value, 0)}`;
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `Rp ${formatNumber(value, 0)}/kg`;
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${formatNumber(value * 100, digits)}%`;
}

export function formatSignedPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value * 100, digits)}%`;
}

export function formatAxisNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${formatNumber(value / 1_000_000_000_000, 1)}T`;
  if (abs >= 1_000_000_000) return `${formatNumber(value / 1_000_000_000, 1)}M`;
  if (abs >= 1_000_000) return `${formatNumber(value / 1_000_000, 1)}Jt`;
  if (abs >= 1_000) return `${formatNumber(value / 1_000, 0)}Rb`;
  return formatNumber(value, 0);
}

export function formatAxisRupiah(value: number): string {
  return `Rp ${formatAxisNumber(value)}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

const UPPERCASE_TITLE_WORDS = new Set(["DKI", "DI", "WPP", "RI"]);

export function titleCase(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split(" ")
    .map((word) => {
      const upper = word.toUpperCase();
      if (UPPERCASE_TITLE_WORDS.has(upper)) return upper;
      if (word.includes(";")) {
        return word
          .split(";")
          .map((part) => titleCase(part.trim()))
          .join("; ");
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ")
    .replace(/\bKep\b/g, "Kep.");
}

export function truncate(value: string, length = 28): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length - 1)}…`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function safeDivide(part: number, total: number): number {
  if (!total) return 0;
  return part / total;
}
