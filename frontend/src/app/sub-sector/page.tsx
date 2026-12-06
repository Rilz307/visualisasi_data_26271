"use client";

import { useMemo } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Coins,
  Layers,
  Scale,
  TrendingUp,
  Waves,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useFilterStore } from "@/store/filterStore";
import { useFilterActions } from "@/hooks/useFilterActions";
import { SubSectorSchema, type SubSectorResponse } from "@/lib/schemas";
import { SECTOR_COLORS, type Metric } from "@/lib/constants";
import {
  formatNumber,
  formatPercent,
  formatPrice,
  formatRupiah,
  formatTon,
  titleCase,
} from "@/lib/utils";
import { KpiCard } from "@/components/shared/kpi-card";
import { Panel } from "@/components/shared/panel";
import { InsightList } from "@/components/shared/insight-list";
import { ScopeBar } from "@/components/shared/scope-bar";
import { SimpleTable } from "@/components/shared/simple-table";
import { DonutChart } from "@/components/charts/donut-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { TrendChart } from "@/components/charts/trend-chart";
import { PageSkeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";

export default function SubSectorPage() {
  const metric = useFilterStore((state) => state.metric);
  const { resetAll } = useFilterActions();
  const { data, error, isLoading, refresh } = useDashboardData<SubSectorResponse>(
    "/sub-sector",
    SubSectorSchema,
  );

  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (isLoading || !data) return <PageSkeleton />;
  if (data.scope.row_count === 0) return <EmptyState onReset={resetAll} />;

  return <SubSectorContent data={data} metric={metric} />;
}

function SubSectorContent({ data, metric }: { data: SubSectorResponse; metric: Metric }) {
  const leader = data.by_jenis_usaha[0];
  const matraLeader = [...data.by_matra].sort((a, b) =>
    metric === "volume" ? b.volume_ton - a.volume_ton : b.nilai_rp - a.nilai_rp,
  )[0];
  const premium = data.efficiency[0];

  const donutItems = data.by_jenis_usaha.map((row) => ({
    label: row.label,
    value: metric === "volume" ? row.volume_ton : row.nilai_rp,
    share: metric === "volume" ? row.share_volume : row.share_nilai,
    color: SECTOR_COLORS[row.label],
  }));

  const incompleteYears = data.coverage.filter((row) => !row.complete);
  const trendNote = useMemo(() => {
    if (incompleteYears.length === 0) return data.trend_note;
    return `${data.trend_note} Tahun parsial: ${incompleteYears
      .map((row) => row.tahun)
      .join(", ")}.`;
  }, [data.trend_note, incompleteYears]);

  return (
    <div className="space-y-4">
      <ScopeBar scope={data.scope} filters={data.filters} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Sub-sektor Dominan"
          value={titleCase(leader?.label ?? "—")}
          sublabel={
            leader
              ? `${formatPercent(
                  metric === "volume" ? leader.share_volume : leader.share_nilai,
                )} ${metric === "volume" ? "volume" : "nilai"} · ${formatPrice(leader.harga_per_kg)}`
              : undefined
          }
          icon={Layers}
          tone="navy"
        />
        <KpiCard
          label="Matra Terbesar"
          value={titleCase(matraLeader?.label ?? "—")}
          sublabel={
            matraLeader
              ? `${formatPercent(
                  metric === "volume" ? matraLeader.share_volume : matraLeader.share_nilai,
                )} pangsa ${metric === "volume" ? "volume" : "nilai"}`
              : undefined
          }
          icon={Waves}
          tone="ocean"
        />
        <KpiCard
          label="Harga per Kg Tertinggi"
          value={formatPrice(premium?.harga_per_kg)}
          sublabel={premium ? premium.label : "Tidak ada unit di atas ambang volume"}
          icon={Coins}
          tone="amber"
        />
        <KpiCard
          label="Sub-sektor Aktif"
          value={`${formatNumber(data.scope.sector_count)} dari 3`}
          sublabel={`${formatNumber(data.scope.province_count)} provinsi · ${formatNumber(
            data.scope.commodity_count,
          )} komoditas`}
          icon={Activity}
          tone="teal"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          title="Struktur Jenis Usaha"
          subtitle="Tangkap laut, tangkap perairan darat, dan budidaya pembesaran."
          icon={Layers}
          bodyClassName="pt-0"
        >
          <DonutChart items={donutItems} metric={metric} height={268} />
        </Panel>

        <Panel
          title="Sub-sektor"
          subtitle="Rincian sub-sektor di dalam jenis usaha."
          icon={Boxes}
        >
          <BarChart
            items={data.by_sub_sector.map((row) => ({
              label: row.label,
              value: metric === "volume" ? row.volume_ton : row.nilai_rp,
              hint: `${formatPercent(
                metric === "volume" ? row.share_volume : row.share_nilai,
              )} pangsa`,
            }))}
            metric={metric}
            height={268}
            maxBars={8}
            color="#0D9488"
          />
        </Panel>

        <Panel
          title="Matra Produksi"
          subtitle="Laut, payau, dan tawar."
          icon={Waves}
        >
          <BarChart
            items={data.by_matra.map((row) => ({
              label: row.label,
              value: metric === "volume" ? row.volume_ton : row.nilai_rp,
              hint: `${formatPercent(
                metric === "volume" ? row.share_volume : row.share_nilai,
              )} pangsa`,
              color:
                row.label === "Laut"
                  ? "#0284C7"
                  : row.label === "Payau"
                    ? "#D97706"
                    : "#059669",
            }))}
            metric={metric}
            height={268}
            maxBars={5}
          />
        </Panel>
      </div>

      <Panel
        title="Tren Historis Produksi"
        subtitle={`${metric === "volume" ? "Volume" : "Nilai ekonomi"} per jenis usaha lintas tahun. Garis putus-putus adalah total.`}
        icon={TrendingUp}
        action={
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
            <ArrowUpRight className="h-3 w-3" />
            {data.trend_totals.length} tahun
          </span>
        }
        bodyClassName="pt-2"
        footer={trendNote}
      >
        <TrendChart
          rows={data.trend}
          totals={data.trend_totals}
          coverage={data.coverage}
          metric={metric}
          height={340}
        />
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="Benchmark Jenis Usaha × Sub-sektor"
          subtitle="Perbandingan volume, nilai, dan harga antar sub-sektor."
          icon={Scale}
        >
          <SimpleTable
            rows={data.benchmark}
            dense
            rowKey={(row) => `${row.jenis_usaha}-${row.sub_sector}`}
            columns={[
              {
                key: "jenis_usaha",
                header: "Jenis Usaha",
                render: (row) => (
                  <div>
                    <p className="font-medium text-slate-800">{row.jenis_usaha}</p>
                    <p className="text-[9px] text-slate-400">{row.sub_sector}</p>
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
                render: (row) =>
                  formatPercent(
                    metric === "volume" ? row.share_volume : row.share_nilai,
                  ),
              },
              {
                key: "provinsi_count",
                header: "Prov",
                align: "right",
                render: (row) => formatNumber(row.provinsi_count),
              },
            ]}
          />
        </Panel>

        <Panel
          title="Efisiensi Harga per Kg"
          subtitle="Unit jenis usaha × matra dengan volume di atas ambang minimum."
          icon={Coins}
        >
          <SimpleTable
            rows={data.efficiency.slice(0, 12)}
            dense
            rowKey={(row) => row.key}
            columns={[
              {
                key: "label",
                header: "Unit",
                render: (row) => (
                  <div>
                    <p className="font-medium text-slate-800">{row.label}</p>
                    <p className="text-[9px] text-slate-400">{row.sub_sector}</p>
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
                key: "nilai_rp",
                header: "Nilai",
                align: "right",
                render: (row) => formatRupiah(row.nilai_rp),
              },
            ]}
          />
        </Panel>
      </div>

      <Panel
        title="Insight Sub-Sektor"
        subtitle="Interpretasi otomatis dari data yang sedang difilter."
        icon={BarChart3}
      >
        <InsightList insights={data.insights} compact />
      </Panel>
    </div>
  );
}
