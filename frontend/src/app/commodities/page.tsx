"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownUp,
  BadgeDollarSign,
  BarChart3,
  Coins,
  Fish,
  Layers,
  Scale,
  Sparkles,
  Tags,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useFilterStore } from "@/store/filterStore";
import { useFilterActions } from "@/hooks/useFilterActions";
import { CommoditiesSchema, type CommoditiesResponse } from "@/lib/schemas";
import type { Metric } from "@/lib/constants";
import {
  formatNumber,
  formatPercent,
  formatPrice,
  formatRupiah,
  formatTon,
  titleCase,
  truncate,
} from "@/lib/utils";
import { KpiCard } from "@/components/shared/kpi-card";
import { Panel } from "@/components/shared/panel";
import { InsightList } from "@/components/shared/insight-list";
import { ScopeBar } from "@/components/shared/scope-bar";
import { SimpleTable } from "@/components/shared/simple-table";
import { TreemapChart } from "@/components/charts/treemap-chart";
import { Segmented } from "@/components/ui/segmented";
import { PageSkeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";

type RankView = "volume" | "nilai";

export default function CommoditiesPage() {
  const metric = useFilterStore((state) => state.metric);
  const { resetAll } = useFilterActions();
  const { data, error, isLoading, refresh } = useDashboardData<CommoditiesResponse>(
    "/commodities",
    CommoditiesSchema,
  );

  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (isLoading || !data) return <PageSkeleton />;
  if (data.scope.row_count === 0) return <EmptyState onReset={resetAll} />;

  return <CommoditiesContent data={data} metric={metric} />;
}

function CommoditiesContent({
  data,
  metric,
}: {
  data: CommoditiesResponse;
  metric: Metric;
}) {
  const [rankView, setRankView] = useState<RankView>("volume");
  const { selectCommodity, resetAll } = useFilterActions();

  const topVolume = data.top_volume[0];
  const topValue = data.top_nilai[0];
  const premium = data.price_efficiency[0];
  const stats = data.price_stats;

  const ranking = rankView === "volume" ? data.top_volume : data.top_nilai;

  const statsRange = useMemo(() => {
    if (stats.p90 === null || stats.p25 === null) return null;
    const max = Math.max(stats.p90, stats.p75 ?? 0, stats.median ?? 0);
    return {
      max,
      p25: (stats.p25 / max) * 100,
      median: ((stats.median ?? 0) / max) * 100,
      p75: ((stats.p75 ?? 0) / max) * 100,
      p90: (stats.p90 / max) * 100,
    };
  }, [stats]);

  return (
    <div className="space-y-4">
      <ScopeBar scope={data.scope} filters={data.filters} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Pemimpin Volume"
          value={titleCase(topVolume?.komoditas ?? "—")}
          sublabel={
            topVolume
              ? `${formatTon(topVolume.volume_ton)} · ${formatPercent(topVolume.share_volume)} pangsa`
              : undefined
          }
          icon={Fish}
          tone="ocean"
        />
        <KpiCard
          label="Pemimpin Nilai"
          value={titleCase(topValue?.komoditas ?? "—")}
          sublabel={
            topValue
              ? `${formatRupiah(topValue.nilai_rp)} · ${formatPercent(topValue.share_nilai)} pangsa`
              : undefined
          }
          icon={BadgeDollarSign}
          tone="teal"
        />
        <KpiCard
          label="Median Harga per Kg"
          value={formatPrice(stats.median)}
          sublabel={`Ambang volume ${formatTon(stats.min_volume_ton)}`}
          icon={Scale}
          tone="emerald"
        />
        <KpiCard
          label="Harga Premium"
          value={formatPrice(premium?.harga_per_kg)}
          sublabel={premium ? titleCase(premium.komoditas) : "Di atas ambang minimum"}
          icon={Sparkles}
          tone="amber"
        />
      </div>

      <Panel
        title="Hierarki Kelompok → Komoditas"
        subtitle="Luas blok mengikuti metrik aktif. Klik blok untuk memfilter komoditas/kelompok."
        icon={Layers}
        action={
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
            <Tags className="h-3 w-3" />
            {formatNumber(data.scope.group_count)} kelompok ·{" "}
            {formatNumber(data.scope.commodity_count)} komoditas
          </span>
        }
        bodyClassName="p-2"
        footer={data.note}
      >
        <TreemapChart
          nodes={data.treemap}
          metric={metric}
          height={400}
          onClick={(node) => {
            if (node.aggregated) return;
            if (node.level === 1 && node.kelompok_ikan) {
              selectCommodity(node.kelompok_ikan);
            } else {
              selectCommodity(node.label);
            }
          }}
        />
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel
          className="xl:col-span-3"
          title="Peringkat Komoditas"
          subtitle="Volume dan nilai ekonomi sering menghasilkan juara yang berbeda."
          icon={BarChart3}
          action={
            <Segmented<RankView>
              value={rankView}
              onChange={setRankView}
              size="sm"
              options={[
                { value: "volume", label: "Volume" },
                { value: "nilai", label: "Nilai" },
              ]}
            />
          }
        >
          <SimpleTable
            rows={ranking}
            dense
            maxHeight={420}
            rowKey={(row) => `${row.komoditas}-${row.kelompok_ikan}`}
            onRowClick={(row) => selectCommodity(row.komoditas)}
            columns={[
              {
                key: "rank",
                header: "#",
                align: "center",
                render: (_row, index) => (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-100 text-[10px] font-semibold text-slate-500">
                    {index + 1}
                  </span>
                ),
              },
              {
                key: "komoditas",
                header: "Komoditas",
                render: (row) => (
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">
                      {titleCase(row.komoditas)}
                    </p>
                    <p className="truncate text-[9px] text-slate-400">
                      {titleCase(row.kelompok_ikan)}
                      {row.has_species_detail ? " · rincian jenis ikan" : ""}
                    </p>
                  </div>
                ),
              },
              {
                key: "volume_ton",
                header: "Volume",
                align: "right",
                render: (row) => formatTon(row.volume_ton),
              },
              {
                key: "nilai_rp",
                header: "Nilai",
                align: "right",
                render: (row) => formatRupiah(row.nilai_rp),
              },
              {
                key: "harga_per_kg",
                header: "Rp/kg",
                align: "right",
                render: (row) => formatPrice(row.harga_per_kg),
              },
              {
                key: "share",
                header: "Pangsa",
                align: "right",
                render: (row) => (
                  <span className="text-slate-500">
                    {formatPercent(
                      rankView === "volume" ? row.share_volume : row.share_nilai,
                    )}
                  </span>
                ),
              },
            ]}
          />
        </Panel>

        <Panel
          className="xl:col-span-2"
          title="Sebaran Harga"
          subtitle="Hanya unit komoditas dengan volume di atas ambang minimum."
          icon={Scale}
        >
          {stats.median === null ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-400">
              Tidak ada unit yang melewati ambang volume.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-slate-400">
                      Median
                    </p>
                    <p className="text-xl font-semibold text-slate-900">
                      {formatPrice(stats.median)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] uppercase tracking-wide text-slate-400">
                      P90
                    </p>
                    <p className="text-sm font-semibold text-teal-700">
                      {formatPrice(stats.p90)}
                    </p>
                  </div>
                </div>
                {statsRange ? (
                  <div className="relative mt-3 h-2 rounded-full bg-gradient-to-r from-sky-100 via-teal-200 to-amber-200">
                    <span
                      className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-slate-500"
                      style={{ left: `${Math.min(100, statsRange.median)}%` }}
                      title="Median"
                    />
                    <span
                      className="absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-teal-700"
                      style={{ left: `${Math.min(100, statsRange.p75)}%` }}
                      title="P75"
                    />
                  </div>
                ) : null}
                <div className="mt-1 flex justify-between text-[9px] text-slate-400">
                  <span>P25 {formatPrice(stats.p25)}</span>
                  <span>P75 {formatPrice(stats.p75)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Harga tertinggi per kg
                </p>
                <SimpleTable
                  rows={data.price_efficiency.slice(0, 8)}
                  dense
                  rowKey={(row) => `${row.komoditas}-${row.rank}`}
                  onRowClick={(row) => selectCommodity(row.komoditas)}
                  columns={[
                    {
                      key: "komoditas",
                      header: "Komoditas",
                      render: (row) => (
                        <span className="font-medium text-slate-700">
                          {truncate(titleCase(row.komoditas), 26)}
                        </span>
                      ),
                    },
                    {
                      key: "harga_per_kg",
                      header: "Harga",
                      align: "right",
                      render: (row) => (
                        <span className="font-semibold text-teal-700">
                          {formatPrice(row.harga_per_kg)}
                        </span>
                      ),
                    },
                    {
                      key: "volume_ton",
                      header: "Volume",
                      align: "right",
                      render: (row) => formatTon(row.volume_ton),
                    },
                  ]}
                />
              </div>
              <p className="text-[10px] leading-relaxed text-slate-400">{stats.method}</p>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="Kesenjangan Peringkat Volume vs Nilai"
          subtitle="Komoditas yang naik/turun peringkat ketika metrik berganti."
          icon={ArrowDownUp}
        >
          <SimpleTable
            rows={data.rank_gaps}
            dense
            rowKey={(row) => row.komoditas}
            onRowClick={(row) => selectCommodity(row.komoditas)}
            emptyText="Tidak ada kesenjangan peringkat ≥ 3 pada filter ini."
            columns={[
              {
                key: "komoditas",
                header: "Komoditas",
                render: (row) => (
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">
                      {titleCase(row.komoditas)}
                    </p>
                    <p className="text-[9px] text-slate-400">
                      {row.direction === "volume_heavy"
                        ? "Lebih kuat secara volume"
                        : "Lebih kuat secara nilai"}
                    </p>
                  </div>
                ),
              },
              {
                key: "rank_volume",
                header: "Rank Vol",
                align: "right",
                render: (row) => `#${row.rank_volume}`,
              },
              {
                key: "rank_nilai",
                header: "Rank Nilai",
                align: "right",
                render: (row) => `#${row.rank_nilai}`,
              },
              {
                key: "gap",
                header: "Gap",
                align: "right",
                render: (row) => (
                  <span
                    className={
                      row.gap > 0
                        ? "font-semibold text-amber-700"
                        : "font-semibold text-teal-700"
                    }
                  >
                    {row.gap > 0 ? "+" : ""}
                    {row.gap}
                  </span>
                ),
              },
              {
                key: "harga_per_kg",
                header: "Rp/kg",
                align: "right",
                render: (row) => formatPrice(row.harga_per_kg),
              },
            ]}
          />
        </Panel>

        <Panel
          title="Insight Komoditas"
          subtitle="Interpretasi otomatis dari hierarki dan harga."
          icon={Coins}
        >
          <InsightList insights={data.insights} compact />
          <button
            type="button"
            onClick={resetAll}
            className="mt-3 w-full rounded-md border border-slate-200 bg-white py-1.5 text-[10px] font-medium text-slate-500 transition-colors hover:border-teal-300 hover:text-teal-700"
          >
            Tampilkan seluruh komoditas nasional
          </button>
        </Panel>
      </div>
    </div>
  );
}
