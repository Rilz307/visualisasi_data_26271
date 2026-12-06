"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CircleDot,
  Crosshair,
  Map,
  MapPin,
  Scale,
  Target,
  Users,
  X,
} from "lucide-react";
import type { Data } from "plotly.js";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useFilterStore } from "@/store/filterStore";
import { useFilterActions } from "@/hooks/useFilterActions";
import { RegionalSchema, type RegionalResponse } from "@/lib/schemas";
import type { Metric } from "@/lib/constants";
import { COLORS } from "@/lib/constants";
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
import { RankList } from "@/components/shared/rank-list";
import { IndonesiaMap } from "@/components/charts/indonesia-map";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import { PageSkeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export default function RegionalPage() {
  const metric = useFilterStore((state) => state.metric);
  const { resetAll } = useFilterActions();
  const { data, error, isLoading, refresh } = useDashboardData<RegionalResponse>(
    "/regional",
    RegionalSchema,
  );

  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (isLoading || !data) return <PageSkeleton />;
  if (data.scope.row_count === 0) return <EmptyState onReset={resetAll} />;

  return <RegionalContent data={data} metric={metric} />;
}

function RegionalContent({ data, metric }: { data: RegionalResponse; metric: Metric }) {
  const { selectProvince, selectRegency, resetAll } = useFilterActions();

  const provinces = useMemo(
    () =>
      [...data.provinces].sort((a, b) =>
        metric === "volume" ? b.volume_ton - a.volume_ton : b.nilai_rp - a.nilai_rp,
      ),
    [data.provinces, metric],
  );
  const regencies = useMemo(
    () =>
      [...data.kabupaten].sort((a, b) =>
        metric === "volume" ? b.volume_ton - a.volume_ton : b.nilai_rp - a.nilai_rp,
      ),
    [data.kabupaten, metric],
  );

  const disparity = metric === "volume" ? data.disparity.volume : data.disparity.nilai;
  const top = provinces[0];
  const selected = data.selected_province;

  const lorenzTrace: Data = {
    type: "scatter",
    mode: "lines",
    name: "Lorenz",
    x: [0, ...disparity.lorenz.map((point) => point.rank / Math.max(1, disparity.count))],
    y: [0, ...disparity.lorenz.map((point) => point.cumulative_share)],
    fill: "tozeroy",
    fillcolor: "rgba(13,148,136,0.12)",
    line: { color: COLORS.teal, width: 2 },
    hovertemplate: "Kumulatif wilayah %{x:.0%}<br>Kumulatif nilai %{y:.1%}<extra></extra>",
  };

  const equalityTrace: Data = {
    type: "scatter",
    mode: "lines",
    name: "Pemerataan sempurna",
    x: [0, 1],
    y: [0, 1],
    line: { color: "#94A3B8", width: 1, dash: "dash" },
    hoverinfo: "skip",
  };

  return (
    <div className="space-y-4">
      <ScopeBar scope={data.scope} filters={data.filters} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Provinsi Teratas"
          value={titleCase(top?.provinsi ?? "—")}
          sublabel={
            top
              ? `${formatPercent(
                  metric === "volume" ? top.share_volume : top.share_nilai,
                )} ${metric === "volume" ? "volume" : "nilai"} · ${
                  metric === "volume" ? formatTon(top.volume_ton) : formatRupiah(top.nilai_rp)
                }`
              : undefined
          }
          icon={MapPin}
          tone="navy"
        />
        <KpiCard
          label="Gini Ratio"
          value={formatNumber(disparity.gini, 3)}
          sublabel={`Ketimpangan antar ${disparity.count} wilayah (${metric === "volume" ? "volume" : "nilai"})`}
          icon={Scale}
          tone="amber"
        />
        <KpiCard
          label="Indeks HHI"
          value={formatNumber(disparity.hhi, 3)}
          sublabel={
            disparity.hhi > 0.25
              ? "Terkonsentrasi tinggi"
              : disparity.hhi > 0.15
                ? "Konsentrasi sedang"
                : "Relatif tersebar"
          }
          icon={Target}
          tone="ocean"
        />
        <KpiCard
          label="Pangsa Top-5"
          value={formatPercent(disparity.top5_share)}
          sublabel={`Top-10 ${formatPercent(disparity.top10_share)} ${metric === "volume" ? "volume" : "nilai"}`}
          icon={BarChart3}
          tone="teal"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Peta Wilayah"
          subtitle="Klik provinsi untuk drill-down kabupaten/kota dan komoditas."
          icon={Map}
          action={
            selected ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  selectProvince("");
                }}
              >
                <X className="h-3.5 w-3.5" />
                Hapus pilihan
              </Button>
            ) : (
              <span className="text-[10px] text-slate-400">
                {formatNumber(data.provinces.length)} provinsi
              </span>
            )
          }
          bodyClassName="p-2"
          footer={
            selected
              ? `Drill-down aktif: ${titleCase(selected.provinsi)}. Klik provinsi lain pada peta untuk berpindah.`
              : "Klik provinsi pada peta atau tabel untuk melihat rincian kabupaten/kota."
          }
        >
          <IndonesiaMap
            map={data.map}
            metric={metric}
            onSelectProvince={(province) =>
              province === selected?.provinsi ? selectProvince("") : selectProvince(province)
            }
            selectedProvince={selected?.provinsi ?? null}
            height={400}
          />
        </Panel>

        {selected ? (
          <Panel
            title={`Drill-down ${titleCase(selected.provinsi)}`}
            subtitle={`${formatNumber(selected.kabupaten_count)} kabupaten/kota · ${formatNumber(
              selected.commodities.length,
            )} komoditas teratas`}
            icon={Crosshair}
            action={
              <Button variant="ghost" size="sm" onClick={() => selectProvince("")}>
                <X className="h-3.5 w-3.5" />
                Tutup
              </Button>
            }
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">
                  Komoditas utama
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-800">
                  {titleCase(selected.top_komoditas)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">
                  Kelompok utama
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-800">
                  {titleCase(selected.top_kelompok)}
                </p>
              </div>
            </div>
            <div className="mt-3">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Komoditas teratas
              </p>
              <RankList
                items={selected.commodities.map((row) => ({
                  key: row.komoditas,
                  label: row.komoditas,
                  value: metric === "volume" ? row.volume_ton : row.nilai_rp,
                  share: metric === "volume" ? row.share_volume : row.share_nilai,
                  secondary: titleCase(row.kelompok_ikan),
                  price: row.harga_per_kg,
                }))}
                metric={metric}
                max={6}
                showPrice
              />
            </div>
            <div className="mt-3 rounded-lg border border-teal-100 bg-teal-50/60 p-2.5">
              <p className="flex items-center gap-1 text-[10px] font-medium text-teal-800">
                <CircleDot className="h-3 w-3" />
                Klik kabupaten pada tabel di bawah untuk memfilter lebih dalam.
              </p>
            </div>
          </Panel>
        ) : (
          <Panel
            title="Ketimpangan Wilayah"
            subtitle={`Kurva Lorenz dan konsentrasi ${metric === "volume" ? "volume" : "nilai"} antar provinsi.`}
            icon={BarChart3}
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">Gini</p>
                <p className="text-lg font-semibold text-slate-900">
                  {formatNumber(disparity.gini, 3)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">HHI</p>
                <p className="text-lg font-semibold text-slate-900">
                  {formatNumber(disparity.hhi, 3)}
                </p>
              </div>
            </div>
            <PlotlyChart
              height={188}
              data={[lorenzTrace, equalityTrace]}
              layout={{
                margin: { l: 44, r: 12, t: 14, b: 34 },
                xaxis: {
                  tickformat: ".0%",
                  range: [0, 1],
                  zeroline: false,
                  gridcolor: "#F1F5F9",
                  tickfont: { size: 9 },
                },
                yaxis: {
                  tickformat: ".0%",
                  range: [0, 1],
                  zeroline: false,
                  gridcolor: "#F1F5F9",
                  tickfont: { size: 9 },
                },
                showlegend: false,
              }}
            />
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              Semakin jauh kurva dari garis diagonal, semakin tinggi ketimpangan
              antarkabupaten/kota/provinsi.
            </p>
          </Panel>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="Peringkat Provinsi"
          subtitle="Klik baris untuk memfilter dashboard ke provinsi tersebut."
          icon={MapPin}
          action={<span className="text-[10px] text-slate-400">{provinces.length} provinsi</span>}
        >
          <SimpleTable
            rows={provinces}
            dense
            maxHeight={380}
            rowKey={(row) => row.provinsi}
            onRowClick={(row) => selectProvince(row.provinsi)}
            columns={[
              {
                key: "provinsi",
                header: "Provinsi",
                render: (row) => (
                  <div>
                    <p className="font-medium text-slate-800">{titleCase(row.provinsi)}</p>
                    <p className="text-[9px] text-slate-400">
                      {row.kabupaten_count} kab/kota ·{" "}
                      {titleCase(row.top_komoditas || "—")}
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
                key: "share",
                header: "Pangsa",
                align: "right",
                render: (row) => (
                  <span className="font-medium text-slate-700">
                    {formatPercent(
                      metric === "volume" ? row.share_volume : row.share_nilai,
                    )}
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
          title="Peringkat Kabupaten/Kota"
          subtitle="Klik baris untuk memfilter provinsi dan kabupaten sekaligus."
          icon={Building2}
          action={
            <span className="text-[10px] text-slate-400">
              {formatNumber(regencies.length)} wilayah
            </span>
          }
        >
          <SimpleTable
            rows={regencies}
            dense
            maxHeight={380}
            rowKey={(row) => `${row.provinsi}-${row.kabupaten_kota}-${row.kabupaten_kota}`}
            onRowClick={(row) => selectRegency(row.kabupaten_kota, row.provinsi)}
            columns={[
              {
                key: "kabupaten_kota",
                header: "Kab/Kota",
                render: (row) => (
                  <div>
                    <p className="font-medium text-slate-800">
                      {titleCase(row.kabupaten_kota)}
                    </p>
                    <p className="text-[9px] text-slate-400">
                      {titleCase(row.provinsi)} · {titleCase(row.top_komoditas || "—")}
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
            ]}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Insight Wilayah"
          subtitle="Interpretasi otomatis dari peta, peringkat, dan ketimpangan."
          icon={Users}
        >
          <InsightList insights={data.insights} compact />
        </Panel>
        <Panel
          title="Aksi Cepat"
          subtitle="Navigasi analisis wilayah."
          icon={ArrowRight}
        >
          <div className="space-y-2">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => selectProvince("")}
            >
              <MapPin className="h-4 w-4" />
              Tampilkan seluruh provinsi
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={resetAll}
            >
              <CircleDot className="h-4 w-4" />
              Reset semua filter
            </Button>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-[10px] leading-relaxed text-slate-500">
              Peta menggunakan batas 38 provinsi. Drill-down kabupaten/kota
              ditampilkan sebagai peringkat karena dataset tidak menyertakan batas
              geometri kabupaten.
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
