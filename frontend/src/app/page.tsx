"use client";

import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Boxes,
  Fish,
  Layers,
  MapPin,
  Scale,
  Trophy,
  Waves,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useFilterStore } from "@/store/filterStore";
import { useFilterActions } from "@/hooks/useFilterActions";
import { OverviewSchema, type OverviewResponse } from "@/lib/schemas";
import { SECTOR_COLORS, type Metric } from "@/lib/constants";
import { formatNumber, formatPercent, formatPrice, formatRupiah, formatTon, titleCase } from "@/lib/utils";
import { KpiCard } from "@/components/shared/kpi-card";
import { Panel } from "@/components/shared/panel";
import { InsightList } from "@/components/shared/insight-list";
import { RankList } from "@/components/shared/rank-list";
import { ScopeBar } from "@/components/shared/scope-bar";
import { DonutChart } from "@/components/charts/donut-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { IndonesiaMap } from "@/components/charts/indonesia-map";
import { PageSkeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export default function OverviewPage() {
  const metric = useFilterStore((state) => state.metric);
  const { selectProvince, selectCommodity, resetAll } = useFilterActions();
  const { data, error, isLoading, refresh } = useDashboardData<OverviewResponse>(
    "/overview",
    OverviewSchema,
  );

  if (error) {
    return <ErrorState error={error} onRetry={() => void refresh()} />;
  }

  if (isLoading || !data) {
    return <PageSkeleton />;
  }

  if (data.scope.row_count === 0) {
    return <EmptyState onReset={resetAll} />;
  }

  return <OverviewContent data={data} metric={metric} />;
}

function OverviewContent({ data, metric }: { data: OverviewResponse; metric: Metric }) {
  const { selectProvince, selectCommodity, resetAll } = useFilterActions();
  const kpis = data.kpis;

  const provinces = [...data.top_provinces].sort((a, b) =>
    metric === "volume" ? b.volume_ton - a.volume_ton : b.nilai_rp - a.nilai_rp,
  );
  const commodities = [...data.top_commodities].sort((a, b) =>
    metric === "volume" ? b.volume_ton - a.volume_ton : b.nilai_rp - a.nilai_rp,
  );

  const top5Share = provinces
    .slice(0, 5)
    .reduce((sum, item) => sum + (metric === "volume" ? item.share_volume : item.share_nilai), 0);

  const donutItems = data.composition.jenis_usaha.map((item) => ({
    label: item.label,
    value: metric === "volume" ? item.volume_ton : item.nilai_rp,
    share: metric === "volume" ? item.share_volume : item.share_nilai,
    color: SECTOR_COLORS[item.label],
  }));

  const matraItems = data.composition.matra.map((item) => ({
    label: item.label,
    value: metric === "volume" ? item.volume_ton : item.nilai_rp,
    hint: `${formatPercent(metric === "volume" ? item.share_volume : item.share_nilai)} pangsa`,
  }));

  const topProvinceValue =
    metric === "volume" ? kpis.top_provinsi?.volume_ton : kpis.top_provinsi?.nilai_rp;
  const topCommodityValue =
    metric === "volume" ? kpis.top_komoditas?.volume_ton : kpis.top_komoditas?.nilai_rp;

  return (
    <div className="space-y-4">
      <ScopeBar scope={data.scope} filters={data.filters} note={data.coverage_note} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Total Volume Produksi"
          value={formatTon(kpis.total_volume_ton)}
          sublabel="Seluruh sub-sektor pada filter aktif"
          icon={Waves}
          tone="ocean"
          trend={kpis.volume_yoy_pct}
          trendLabel={
            kpis.yoy_reference_year ? `vs ${kpis.yoy_reference_year}` : undefined
          }
        />
        <KpiCard
          label="Nilai Ekonomi"
          value={formatRupiah(kpis.total_nilai_rp)}
          sublabel="Nilai produksi dalam Rupiah penuh"
          icon={Banknote}
          tone="teal"
          trend={kpis.nilai_yoy_pct}
          trendLabel={
            kpis.yoy_reference_year ? `vs ${kpis.yoy_reference_year}` : undefined
          }
        />
        <KpiCard
          label="Harga Rata-rata"
          value={formatPrice(kpis.harga_per_kg)}
          sublabel="Nilai ÷ (volume × 1.000 kg)"
          icon={Scale}
          tone="emerald"
        />
        <KpiCard
          label="Sentra Provinsi"
          value={titleCase(kpis.top_provinsi?.label ?? "—")}
          sublabel={
            topProvinceValue
              ? `${formatPercent(kpis.top_provinsi?.share_volume ?? 0)} volume · ${
                  kpis.top_provinsi
                    ? metric === "volume"
                      ? formatTon(kpis.top_provinsi.volume_ton)
                      : formatRupiah(kpis.top_provinsi.nilai_rp)
                    : "—"
                }`
              : undefined
          }
          icon={MapPin}
          tone="navy"
        />
        <KpiCard
          label="Komoditas Utama"
          value={titleCase(kpis.top_komoditas?.label ?? "—")}
          sublabel={
            topCommodityValue
              ? `${formatPercent(kpis.top_komoditas?.share_volume ?? 0)} volume · ${
                  kpis.top_komoditas ? formatPrice(kpis.top_komoditas.harga_per_kg) : "—"
                }`
              : undefined
          }
          icon={Fish}
          tone="amber"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Peta Produksi Wilayah"
          subtitle="Klik provinsi pada peta untuk memfilter seluruh halaman. Klik provinsi yang sama untuk melepas filter."
          icon={MapPin}
          action={
            <div className="flex items-center gap-1.5">
              {data.filters.provinsi.length > 0 ? (
                <Button variant="ghost" size="sm" onClick={() => selectProvince("")}>
                  Semua provinsi
                </Button>
              ) : null}
              <Button asChild variant="outline" size="sm">
                <Link href="/regional">
                  Analisis wilayah
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          }
          bodyClassName="p-2"
        >
          <IndonesiaMap
            map={data.map}
            metric={metric}
            onSelectProvince={(province) =>
              province === data.filters.provinsi[0]
                ? selectProvince("")
                : selectProvince(province)
            }
            selectedProvince={data.filters.provinsi[0] ?? null}
            height={380}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-1 pt-1 text-[10px] text-slate-400">
            <span>
              {formatNumber(data.map.length)} provinsi memiliki data pada filter ini
            </span>
            <span className="text-[9px]">
              Warna memakai skala logaritmik · klik provinsi untuk memfilter
            </span>
          </div>
        </Panel>

        <Panel
          title="Insight Otomatis"
          subtitle="Dihitung langsung dari irisan data yang sedang aktif."
          icon={Trophy}
          bodyClassName="space-y-2"
        >
          <InsightList insights={data.insights} />
          {kpis.yoy_note ? (
            <p className="rounded-md bg-amber-50 px-2 py-1.5 text-[10px] leading-relaxed text-amber-700">
              {kpis.yoy_note}
            </p>
          ) : null}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          title="Komposisi Jenis Usaha"
          subtitle="Kontribusi tangkap laut, perairan darat, dan budidaya."
          icon={Layers}
          bodyClassName="pt-0"
        >
          <DonutChart
            items={donutItems}
            metric={metric}
            height={250}
            centerLabel="Total"
          />
        </Panel>

        <Panel
          title="Distribusi Matra"
          subtitle="Laut, payau, dan tawar."
          icon={Waves}
        >
          <BarChart items={matraItems} metric={metric} height={250} maxBars={6} />
        </Panel>

        <Panel
          title="Konsentrasi Wilayah"
          subtitle="Seberapa terkonsentrasi produksi pada provinsi teratas."
          icon={Boxes}
          bodyClassName="space-y-4"
        >
          <div>
            <div className="flex items-end justify-between">
              <span className="text-2xl font-semibold tracking-tight text-slate-900">
                {formatPercent(top5Share)}
              </span>
              <span className="text-[10px] text-slate-400">
                {metric === "volume" ? "pangsa volume" : "pangsa nilai"} 5 provinsi
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-ocean-600 to-teal-500"
                style={{ width: `${Math.min(100, top5Share * 100)}%` }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
              <p className="text-[9px] uppercase tracking-wide text-slate-400">Provinsi</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">
                {formatNumber(data.scope.province_count)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
              <p className="text-[9px] uppercase tracking-wide text-slate-400">Kab/Kota</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">
                {formatNumber(data.scope.regency_count)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
              <p className="text-[9px] uppercase tracking-wide text-slate-400">Sub-sektor</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">
                {formatNumber(data.scope.sector_count)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
              <p className="text-[9px] uppercase tracking-wide text-slate-400">Baris data</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">
                {formatNumber(data.scope.row_count)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="w-full rounded-md border border-slate-200 bg-white py-1.5 text-[10px] font-medium text-slate-500 transition-colors hover:border-teal-300 hover:text-teal-700"
          >
            Tampilkan seluruh Indonesia
          </button>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Peringkat Provinsi"
          subtitle="Klik untuk memfilter seluruh dashboard ke provinsi tersebut."
          icon={MapPin}
          action={
            <span className="text-[10px] text-slate-400">
              Top {Math.min(10, provinces.length)}
            </span>
          }
        >
          <RankList
            items={provinces.map((row) => ({
              key: row.provinsi,
              label: row.provinsi,
              value: metric === "volume" ? row.volume_ton : row.nilai_rp,
              share: metric === "volume" ? row.share_volume : row.share_nilai,
              secondary: `Komoditas: ${titleCase(row.top_komoditas || "—")}`,
              price: row.harga_per_kg,
            }))}
            metric={metric}
            max={10}
            onSelect={(item) => selectProvince(item.key)}
            showPrice
          />
        </Panel>

        <Panel
          title="Peringkat Komoditas"
          subtitle="Klik untuk memfilter kelompok/jenis ikan pada dashboard."
          icon={Fish}
          action={
            <span className="text-[10px] text-slate-400">
              Top {Math.min(10, commodities.length)}
            </span>
          }
        >
          <RankList
            items={commodities.map((row) => ({
              key: row.komoditas,
              label: row.komoditas,
              value: metric === "volume" ? row.volume_ton : row.nilai_rp,
              share: metric === "volume" ? row.share_volume : row.share_nilai,
              secondary: `Kelompok: ${titleCase(row.kelompok_ikan || "—")}`,
              price: row.harga_per_kg,
            }))}
            metric={metric}
            max={10}
            onSelect={(item) => selectCommodity(item.key)}
            showPrice
          />
        </Panel>
      </div>
    </div>
  );
}
