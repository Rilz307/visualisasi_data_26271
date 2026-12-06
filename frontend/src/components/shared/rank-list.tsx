"use client";

import type { Metric } from "@/lib/constants";
import { formatPercent, formatPrice, formatRupiah, formatTon, titleCase } from "@/lib/utils";
import { cn } from "@/lib/utils";

export type RankItem = {
  key: string;
  label: string;
  value: number;
  share: number;
  secondary?: string;
  hint?: string;
  price?: number | null;
};

export function RankList({
  items,
  metric,
  max = 10,
  onSelect,
  selectedKey,
  showPrice = false,
}: {
  items: RankItem[];
  metric: Metric;
  max?: number;
  onSelect?: (item: RankItem) => void;
  selectedKey?: string | null;
  showPrice?: boolean;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-400">
        Tidak ada data peringkat untuk filter ini.
      </p>
    );
  }

  const sorted = [...items]
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, max);
  const maxValue = sorted[0]?.value ?? 1;

  return (
    <div className="divide-y divide-slate-100">
      {sorted.map((item, index) => {
        const active = selectedKey === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={onSelect ? () => onSelect(item) : undefined}
            className={cn(
              "group flex w-full items-center gap-2.5 py-2 text-left transition-colors first:pt-0 last:pb-0",
              onSelect ? "cursor-pointer px-1 hover:bg-slate-50/80" : "cursor-default",
              active && "rounded-md bg-teal-50/70 ring-1 ring-teal-200",
            )}
            disabled={!onSelect}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-semibold",
                index < 3
                  ? "bg-navy-950 text-white"
                  : "bg-slate-100 text-slate-500",
              )}
            >
              {index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-slate-700 group-hover:text-slate-900">
                  {titleCase(item.label)}
                </span>
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-800">
                  {metric === "volume" ? formatTon(item.value) : formatRupiah(item.value)}
                </span>
              </span>
              <span className="mt-1 flex items-center gap-2">
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-ocean-600 to-teal-500"
                    style={{
                      width: `${Math.max(1.5, (item.value / maxValue) * 100)}%`,
                    }}
                  />
                </span>
                <span className="w-9 shrink-0 text-right text-[9px] tabular-nums text-slate-400">
                  {formatPercent(item.share)}
                </span>
              </span>
              {showPrice || item.secondary ? (
                <span className="mt-0.5 flex items-center justify-between gap-2 text-[9px] text-slate-400">
                  <span className="truncate">{item.secondary ?? ""}</span>
                  {showPrice ? (
                    <span className="shrink-0">{formatPrice(item.price)}</span>
                  ) : null}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
