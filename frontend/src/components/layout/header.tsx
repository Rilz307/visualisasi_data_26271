"use client";

import { usePathname } from "next/navigation";
import { CalendarRange, Menu, RotateCcw, WifiOff } from "lucide-react";
import { useMetadata } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { PAGE_META } from "@/lib/constants";
import { useFilterStore } from "@/store/filterStore";
import { cn } from "@/lib/utils";

export function Header({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const { metadata, error } = useMetadata();
  const tahun = useFilterStore((state) => state.tahun);
  const reset = useFilterStore((state) => state.reset);
  const meta = PAGE_META[pathname] ?? {
    title: "KKP Insight",
    eyebrow: "Fisheries Intelligence",
    icon: undefined,
  };
  const Icon = meta.icon;

  const yearLabel =
    tahun === "all"
      ? "Semua tahun"
      : `Tahun ${tahun || metadata?.default_year || "—"}`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onMenu}
          aria-label="Buka menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          {Icon ? (
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 sm:flex">
              <Icon className="h-4 w-4" />
            </div>
          ) : null}
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-700">
              {meta.eyebrow}
            </p>
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-900">
              {meta.title}
            </h1>
          </div>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
              error
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-slate-200 bg-slate-50 text-slate-600",
            )}
          >
            {error ? (
              <WifiOff className="h-3 w-3" />
            ) : (
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
            )}
            {error ? "API offline" : "Data aktif"}
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600">
            <CalendarRange className="h-3 w-3 text-slate-400" />
            {yearLabel}
            {metadata ? (
              <span className="text-slate-400">
                · {metadata.years[0]}–{metadata.years[metadata.years.length - 1]}
              </span>
            ) : null}
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => reset(metadata?.default_year)}
          className="shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </Button>
      </div>
    </header>
  );
}
