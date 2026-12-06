"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CircleDollarSign,
  Grid3x3,
  Maximize2,
  Minimize2,
  ScatterChart,
  Target,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useFilterStore } from "@/store/filterStore";
import { useFilterActions } from "@/hooks/useFilterActions";
import { DeepDiveSchema, type DeepDiveResponse } from "@/lib/schemas";
import { QUADRANT_META, type Metric } from "@/lib/constants";
import {
  formatNumber,
  formatPercent,
  formatRupiah,
  formatTon,
  titleCase,
} from "@/lib/utils";
import { KpiCard } from "@/components/shared/kpi-card";
import { Panel } from "@/components/shared/panel";
import { InsightList } from "@/components/shared/insight-list";
import { ScopeBar } from "@/components/shared/scope-bar";
import { SimpleTable } from "@/components/shared/simple-table";
import { ScatterQuadrantChart } from "@/components/charts/scatter-quadrant-chart";
import { HeatmapChart } from "@/components/charts/heatmap-chart";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";

type GroupBy = "komoditas" | "provinsi";

export default function DeepDivePage() {
  const metric = useFilterStore((state) => state.metric);
  const [groupBy, setGroupBy] = useState<GroupBy>("komoditas");
  const [logScale, setLogScale] = useState(true);
  const { resetAll } = useFilterActions();
  const { data, error, isLoading, refresh } = useDashboardData<DeepDiveResponse>(
    "/deep-dive",
    DeepDiveSchema,
    { group_by: groupBy },
  );

  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (isLoading || !data) return <PageSkeleton />;
  if (data.scope.row_count === 0) return <EmptyState onReset={resetAll} />;

  return (
    <DeepDiveContent
      data={data}
      metric={metric}
      groupBy={groupBy}
      setGroupBy={setGroupBy}
      logScale={logScale}
      setLogScale={setLogScale}
    />
  );
}

function DeepDiveContent({
  data,
  metric,
  groupBy,
  setGroupBy,
  logScale,
  setLogScale,
}: {
  data: DeepDiveResponse;
  metric: Metric;
  groupBy: GroupBy;
  setGroupBy: (value: GroupBy) => void;
  logScale: boolean;
  setLogScale: (value: boolean) => void;
}) {
  const { selectProvince, selectCommodity } = useFilterActions();
  const medians = data.medians;
  const quadrants = [...data.quadrants].sort(
    (a, b) =>
      Object.keys(QUADRANT_META).indexOf(a.quadrant) -
      Object.keys(QUADRANT_META).indexOf(b.quadrant),
  );
  const outliers = data.outliers;

  return (
    <div className="space-y-4">
      <ScopeBar scope={data.scope} filters={data.filters} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quadrants.map((quadrant) => {
          const meta = QUADRANT_META[quadrant.quadrant];
          return (
            <div
              key={quadrant.quadrant}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white"
                  style={{ background: meta?.color ?? "#64748B" }}
                >
                  <Target className="h-2.5 w-2.5" />
                  {meta?.short ?? quadrant.label}
                </span>
                <span className="text-[10px] text-slate-400">
                  {formatNumber(quadrant.count)} unit
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-1">
                <span className="text-xl font-semibold text-slate-900">
                  {formatPercent(quadrant.share_volume)}
                </span>
                <span className="text-[10px] text-slate-400">volume</span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {formatPercent(quadrant.share_nilai)} nilai ·{" "}
                {formatTon(quadrant.volume_ton)}
              </p>
              <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-slate-400">
                {meta?.description}
              </p>
            </div>
          );
        })}
      </div>

      <Panel
        title={`Kuadran Strategis: ${groupBy === "komoditas" ? "Komoditas" : "Provinsi"}`}
        subtitle={`Sumbu X = volume, sumbu Y = nilai ekonomi. Garis putus-putus adalah median. ${
          groupBy === "komoditas"
            ? "Klik titik untuk memfilter komoditas."
            : "Klik titik untuk memfilter provinsi."
        }`}
        icon={ScatterChart}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<GroupBy>
              value={groupBy}
              onChange={setGroupBy}
              size="sm"
              options={[
                { value: "komoditas", label: "Komoditas" },
                { value: "provinsi", label: "Provinsi" },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLogScale(!logScale)}
              title={logScale ? "Gunakan skala linear" : "Gunakan skala logaritmik"}
            >
              {logScale ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              {logScale ? "Log" : "Linear"}
            </Button>
          </div>
        }
        bodyClassName="pt-2"
        footer={`${data.note} Median volume ${formatTon(medians.volume_ton ?? 0)}; median nilai ${formatRupiah(
          medians.nilai_rp ?? 0,
        )}.`}
      >
        <ScatterQuadrantChart
          points={data.scatter}
          medians={medians}
          metric={metric}
          logScale={logScale}
          height={460}
          onSelect={(point) => {
            if (groupBy === "provinsi") {
              selectProvince(point.key);
            } else {
              selectCommodity(point.key);
            }
          }}
        />
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel
          className="xl:col-span-3"
          title="Heatmap Spesialisasi Wilayah × Kelompok"
          subtitle="Warna menunjukkan intensitas pangsa kelompok di dalam provinsi."
          icon={Grid3x3}
        >
          <HeatmapChart heatmap={data.heatmap} metric={metric} height={460} />
        </Panel>

        <div className="space-y-4 xl:col-span-2">
          <Panel
            title="Statistik Harga"
            subtitle="Harga per kg pada unit yang melewati ambang volume."
            icon={CircleDollarSign}
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">Median</p>
                <p className="text-base font-semibold text-slate-900">
                  {data.price_stats.median === null
                    ? "—"
                    : formatRupiah(data.price_stats.median)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">P90</p>
                <p className="text-base font-semibold text-slate-900">
                  {data.price_stats.p90 === null
                    ? "—"
                    : formatRupiah(data.price_stats.p90)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">P25</p>
                <p className="text-sm font-semibold text-slate-700">
                  {data.price_stats.p25 === null
                    ? "—"
                    : formatRupiah(data.price_stats.p25)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">P75</p>
                <p className="text-sm font-semibold text-slate-700">
                  {data.price_stats.p75 === null
                    ? "—"
                    : formatRupiah(data.price_stats.p75)}
                </p>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
              {data.price_stats.method}
            </p>
          </Panel>

          <Panel
            title="Outlier Harga"
            subtitle="Di luar pagar Q1/Q3 ± 1,5 IQR."
            icon={AlertTriangle}
          >
            <SimpleTable
              rows={outliers}
              dense
              maxHeight={260}
              rowKey={(row) => `${row.key}-${row.reason}`}
              emptyText="Tidak ada outlier harga pada filter ini."
              columns={[
                {
                  key: "label",
                  header: "Unit",
                  render: (row) => (
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">
                        {titleCase(row.label)}
                      </p>
                      <p className="text-[9px] text-slate-400">{row.reason}</p>
                    </div>
                  ),
                },
                {
                  key: "harga_per_kg",
                  header: "Rp/kg",
                  align: "right",
                  render: (row) => (
                    <span className="font-semibold text-rose-600">
                      {formatRupiah(row.harga_per_kg)}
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
          </Panel>
        </div>
      </div>

      <Panel
        title="Insight Kuadran"
        subtitle="Bacaan otomatis atas sebaran volume dan nilai."
        icon={ArrowLeftRight}
      >
        <InsightList insights={data.insights} compact />
      </Panel>
    </div>
  );
}
