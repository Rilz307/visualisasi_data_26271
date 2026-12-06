"use client";

import { useState, type ReactNode } from "react";
import { Header } from "@/components/layout/header";
import { MobileSidebar, Sidebar } from "@/components/layout/sidebar";
import { GlobalFilterBar } from "@/components/filters/global-filter-bar";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-mist-50">
      <Sidebar />
      <MobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-h-screen flex-col lg:pl-[264px]">
        <Header onMenu={() => setMobileOpen(true)} />
        <GlobalFilterBar />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 lg:px-6">
          {children}
        </main>
        <footer className="border-t border-slate-200/80 px-4 py-3 lg:px-6">
          <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-1 text-[10px] leading-relaxed text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p>
              KKP Insight · Data Statistik Produksi Perikanan Kementerian Kelautan dan
              Perikanan. Seluruh angka dihitung dari dataset yang dibersihkan oleh pipeline
              ETL.
            </p>
            <p className="shrink-0 font-medium text-slate-500">
              No dummy data · Audit pembersihan tersedia
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
