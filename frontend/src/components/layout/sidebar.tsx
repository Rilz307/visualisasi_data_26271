"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Database, Waves, X } from "lucide-react";
import { NAV_ITEMS } from "@/lib/constants";
import { useMetadata } from "@/components/providers";
import { cn } from "@/lib/utils";

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { metadata, error } = useMetadata();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-ocean-600 shadow-lg shadow-teal-950/30">
          <Waves className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight text-white">KKP Insight</p>
          <p className="truncate text-[10px] uppercase tracking-[0.16em] text-slate-400">
            Fisheries Intelligence
          </p>
        </div>
      </div>

      <div className="mx-5 h-px bg-white/10" />

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          Workspace
        </p>
        <nav className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center gap-3 rounded-lg border px-2.5 py-2 text-[13px] transition-colors",
                  active
                    ? "border-white/10 bg-white/10 text-white shadow-sm"
                    : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-100",
                )}
                aria-current={active ? "page" : undefined}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors",
                    active
                      ? "bg-teal-500/20 text-teal-300"
                      : "bg-white/5 text-slate-500 group-hover:text-slate-300",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span className="block truncate text-[10px] text-slate-500 group-hover:text-slate-400">
                    {item.short}
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="px-3 pb-4">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Database className="h-3.5 w-3.5 text-teal-300" />
            Sumber Data
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
            {metadata?.dataset_name ?? "Data Statistik Produksi Perikanan KKP"}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                error ? "bg-rose-400" : metadata ? "bg-emerald-400" : "bg-amber-400",
              )}
            />
            <span className="text-[10px] text-slate-500">
              {error
                ? "Backend tidak terhubung"
                : metadata
                  ? `${metadata.totals.rows ? "Data aktif" : "Data kosong"} · ${metadata.years[0]}–${metadata.years[metadata.years.length - 1]}`
                  : "Memuat metadata…"}
            </span>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between px-1 text-[9px] uppercase tracking-wider text-slate-600">
          <span className="flex items-center gap-1">
            <Activity className="h-3 w-3" />
            Executive BI
          </span>
          <span>v1.0</span>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col bg-navy-950 lg:flex">
      <SidebarContent />
    </aside>
  );
}

export function MobileSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        type="button"
        aria-label="Tutup menu"
        className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <aside className="absolute inset-y-0 left-0 w-[280px] bg-navy-950 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-4 z-10 rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Tutup menu"
        >
          <X className="h-4 w-4" />
        </button>
        <SidebarContent onNavigate={onClose} />
      </aside>
    </div>
  );
}
