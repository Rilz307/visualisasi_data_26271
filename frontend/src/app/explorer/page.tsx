"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  FilterX,
  Info,
  Search,
  ShieldCheck,
  Table2,
} from "lucide-react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import { useDashboardData, useDebounce } from "@/hooks/useDashboardData";
import { useMetadata } from "@/components/providers";
import { useFilterStore } from "@/store/filterStore";
import { useFilterActions } from "@/hooks/useFilterActions";
import { ExplorerSchema, type ExplorerResponse, type ExplorerRow } from "@/lib/schemas";
import { exportUrl, filterParamsFromState } from "@/lib/api";
import {
  formatNumber,
  formatPrice,
  formatRupiah,
  formatTon,
  titleCase,
} from "@/lib/utils";
import { Panel } from "@/components/shared/panel";
import { ScopeBar } from "@/components/shared/scope-bar";
import { SimpleTable } from "@/components/shared/simple-table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";

const columnHelper = createColumnHelper<ExplorerRow>();

type AuditShape = {
  raw_rows?: number;
  clean_rows?: number;
  rows_dropped_or_merged?: number;
  duplicate_rows_merged?: number;
  errors?: unknown[];
  files?: Array<Record<string, unknown>>;
  checks?: Record<string, unknown>;
  units?: Record<string, string>;
  dimensions?: Record<string, unknown>;
  value_corrections?: Array<Record<string, unknown>>;
  generated_at?: string;
  pipeline_version?: string;
};

const CHECK_LABELS: Record<string, string> = {
  duplicate_rows_merged: "Baris duplikat digabung",
  negative_volume_rows: "Volume negatif",
  negative_value_rows: "Nilai negatif",
  zero_volume_rows: "Volume nol",
  zero_value_rows: "Nilai nol",
  missing_kabupaten_rows: "Kab/Kota kosong",
  missing_matra_rows: "Matra kosong",
  non_ton_volume_rows: "Volume non-Ton",
  provisional_rows_dropped: "Baris 2026** dibuang",
  matra_inferred_rows: "Matra diinferensi",
  unit_consistency: "Konsistensi satuan",
};

const CHECK_WARNING_KEYS = new Set([
  "zero_volume_rows",
  "zero_value_rows",
  "missing_kabupaten_rows",
  "matra_inferred_rows",
  "provisional_rows_dropped",
]);

export default function ExplorerPage() {
  const metadataContext = useMetadata();
  const { resetAll } = useFilterActions();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [searchInput, setSearchInput] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "tahun", desc: true },
  ]);
  const search = useDebounce(searchInput, 350);
  const sortingString = sorting
    .map((item) => `${item.id}:${item.desc ? "desc" : "asc"}`)
    .join(",");

  const { data, error, isLoading, isValidating, refresh } =
    useDashboardData<ExplorerResponse>("/explorer", ExplorerSchema, {
      page,
      page_size: pageSize,
      search,
      sorting: sortingString,
    });

  useEffect(() => {
    setPage(1);
  }, [search, pageSize, sortingString]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("tahun", {
        header: "Tahun",
        cell: (info) => (
          <span className="font-semibold text-slate-700">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor("provinsi", {
        header: "Provinsi",
        cell: (info) => (
          <span className="font-medium text-slate-700">
            {titleCase(info.getValue())}
          </span>
        ),
      }),
      columnHelper.accessor("kabupaten_kota", {
        header: "Kab/Kota",
        cell: (info) => (
          <span className="text-slate-600">
            {info.getValue() ? titleCase(info.getValue()) : "—"}
          </span>
        ),
      }),
      columnHelper.accessor("jenis_usaha", {
        header: "Jenis Usaha",
        cell: (info) => <span className="text-slate-600">{info.getValue()}</span>,
      }),
      columnHelper.accessor("matra", {
        header: "Matra",
        cell: (info) => (
          <Badge variant={info.getValue() === "Laut" ? "sky" : info.getValue() === "Tawar" ? "emerald" : "amber"}>
            {info.getValue() || "—"}
          </Badge>
        ),
      }),
      columnHelper.accessor("wpp", {
        header: "WPP",
        cell: (info) => <span className="text-slate-500">{info.getValue() || "—"}</span>,
      }),
      columnHelper.accessor("kelompok_ikan", {
        header: "Kelompok",
        cell: (info) => <span className="text-slate-600">{titleCase(info.getValue())}</span>,
      }),
      columnHelper.accessor("jenis_ikan", {
        header: "Jenis Ikan",
        cell: (info) => (
          <span className="text-slate-600">{info.getValue() ? titleCase(info.getValue()) : "—"}</span>
        ),
      }),
      columnHelper.accessor("komoditas", {
        header: "Komoditas",
        cell: (info) => (
          <span className="font-medium text-slate-700">{titleCase(info.getValue())}</span>
        ),
      }),
      columnHelper.accessor("volume_ton", {
        header: "Volume (Ton)",
        cell: (info) => (
          <span className="tabular-nums text-slate-700">{formatTon(info.getValue())}</span>
        ),
      }),
      columnHelper.accessor("nilai_rp", {
        header: "Nilai (Rp)",
        cell: (info) => (
          <span className="tabular-nums text-slate-700">{formatRupiah(info.getValue())}</span>
        ),
      }),
      columnHelper.accessor("harga_per_kg", {
        header: "Rp/kg",
        cell: (info) => (
          <span className="tabular-nums text-slate-600">{formatPrice(info.getValue())}</span>
        ),
      }),
    ],
    [],
  );

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    manualSorting: true,
    manualPagination: true,
    pageCount: data?.total_pages ?? 0,
    getCoreRowModel: getCoreRowModel(),
  });

  const state = useFilterStore();
  const downloadHref = exportUrl(
    filterParamsFromState({
      tahun: state.tahun,
      provinsi: state.provinsi,
      kabupaten: state.kabupaten,
      jenisUsaha: state.jenisUsaha,
      matra: state.matra,
      kelompok: state.kelompok,
      jenisIkan: state.jenisIkan,
    }),
    search,
    sortingString,
  );

  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;

  return (
    <div className="space-y-4">
      {data ? <ScopeBar scope={data.scope} filters={data.filters} /> : null}

      <Panel
        title="Data Explorer"
        subtitle="Pencarian, pengurutan, dan paginasi dilakukan di server. Ekspor CSV mengikuti filter aktif."
        icon={Table2}
        action={
          <a href={downloadHref} download className="no-print">
            <Button variant="secondary" size="sm">
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </Button>
          </a>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Cari provinsi, kabupaten, komoditas, WPP…"
              className="pl-8"
              aria-label="Cari data"
            />
          </div>
          {searchInput ? (
            <Button variant="ghost" size="sm" onClick={() => setSearchInput("")}>
              <FilterX className="h-3.5 w-3.5" />
              Bersihkan
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2 text-[10px] text-slate-400">
            <span>{data ? `${formatNumber(data.total)} baris` : "…"}</span>
            <NativeSelect
              value={String(pageSize)}
              onChange={(event) => setPageSize(Number(event.target.value))}
              className="h-8 w-[86px] text-[11px]"
              options={[
                { value: "25", label: "25 / hal" },
                { value: "50", label: "50 / hal" },
                { value: "100", label: "100 / hal" },
                { value: "250", label: "250 / hal" },
              ]}
              aria-label="Baris per halaman"
            />
          </div>
        </div>

        {isLoading && !data ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        ) : !data || data.rows.length === 0 ? (
          <EmptyState
            compact
            title="Tidak ada baris yang cocok"
            description="Ubah kata kunci, longgarkan filter global, atau reset pencarian."
            onReset={() => {
              setSearchInput("");
              resetAll();
            }}
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full min-w-[1180px] border-collapse text-left">
              <thead className="bg-slate-50/95">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const sorted = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          className="whitespace-nowrap border-b border-slate-200 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                        >
                          {header.isPlaceholder ? null : (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-1 text-left hover:text-slate-800"
                            >
                              {flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                              {sorted === "asc" ? (
                                <ArrowUp className="h-3 w-3 text-teal-600" />
                              ) : sorted === "desc" ? (
                                <ArrowDown className="h-3 w-3 text-teal-600" />
                              ) : (
                                <ArrowUpDown className="h-3 w-3 text-slate-300" />
                              )}
                            </button>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-slate-50 last:border-0 hover:bg-teal-50/30"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="whitespace-nowrap px-3 py-1.5 text-[11px]"
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] text-slate-400">
            {data
              ? `Halaman ${data.page} dari ${Math.max(1, data.total_pages)} · ${
                  data.isValidating ? "memuat…" : `${formatNumber(data.page_size)} baris/halaman`
                }`
              : "Memuat data…"}
            {isValidating ? (
              <span className="ml-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-teal-500" />
            ) : null}
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </Button>
            <span className="min-w-16 text-center text-[11px] font-medium text-slate-600">
              {data ? `${data.page} / ${Math.max(1, data.total_pages)}` : "—"}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!data || page >= data.total_pages}
              onClick={() => setPage((value) => value + 1)}
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Panel>

      <AuditSection audit={metadataContext.metadata?.audit as AuditShape | undefined} />
    </div>
  );
}

function AuditSection({ audit }: { audit?: AuditShape }) {
  if (!audit || Object.keys(audit).length === 0) {
    return (
      <Panel
        title="Audit Kualitas Data"
        subtitle="Ringkasan pipeline ETL."
        icon={ShieldCheck}
      >
        <div className="flex items-center gap-2 rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-700">
          <AlertTriangle className="h-4 w-4" />
          Audit belum tersedia. Jalankan `python run_etl.py` di folder backend.
        </div>
      </Panel>
    );
  }

  const checks = audit.checks ?? {};
  const files = audit.files ?? [];
  const corrections = audit.value_corrections ?? [];
  const clean = Number(audit.clean_rows ?? 0);
  const raw = Number(audit.raw_rows ?? 0);
  const dropped = Number(audit.rows_dropped_or_merged ?? 0);

  const summary = [
    { label: "Baris mentah", value: formatNumber(raw), icon: FileSpreadsheet },
    { label: "Baris bersih", value: formatNumber(clean), icon: CheckCircle2 },
    { label: "Dibuang/digabung", value: formatNumber(dropped), icon: FilterX },
    {
      label: "Error pipeline",
      value: formatNumber(Array.isArray(audit.errors) ? audit.errors.length : 0),
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-4">
      <Panel
        title="Audit Kualitas Data & Pipeline ETL"
        subtitle="Transparansi pembersihan: setiap baris yang dibuang, digabung, atau dikoreksi tercatat."
        icon={ShieldCheck}
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">v{String(audit.pipeline_version ?? "—")}</Badge>
            <Badge variant="teal">
              {audit.generated_at ? new Date(String(audit.generated_at)).toLocaleString("id-ID") : "—"}
            </Badge>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {summary.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-wide text-slate-400">
                  <Icon className="h-3 w-3" />
                  {item.label}
                </div>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {item.value}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <SimpleTable
            rows={files}
            dense
            rowKey={(row, index) => `${row.file}-${index}`}
            columns={[
              {
                key: "dataset_label",
                header: "Dataset",
                render: (row) => (
                  <div>
                    <p className="font-medium text-slate-800">
                      {String(row.dataset_label ?? "—")}
                    </p>
                    <p className="max-w-[240px] truncate text-[9px] text-slate-400">
                      {String(row.file ?? "")}
                    </p>
                  </div>
                ),
              },
              {
                key: "raw_rows",
                header: "Mentah",
                align: "right",
                render: (row) => formatNumber(Number(row.raw_rows ?? 0)),
              },
              {
                key: "clean_rows",
                header: "Bersih",
                align: "right",
                render: (row) => formatNumber(Number(row.clean_rows ?? 0)),
              },
              {
                key: "value_unit",
                header: "Satuan nilai",
                render: (row) => (
                  <span className="text-[10px]">{String(row.value_unit ?? "—")}</span>
                ),
              },
            ]}
          />

          <div className="rounded-lg border border-slate-100">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Pemeriksaan kualitas
            </div>
            <div className="grid grid-cols-1 gap-x-4 p-3 sm:grid-cols-2">
              {Object.entries(checks).map(([key, value]) => {
                const isWarning =
                  CHECK_WARNING_KEYS.has(key) && value !== 0 && value !== "";
                const isText = typeof value === "string";
                return (
                  <div
                    key={key}
                    className="flex items-start justify-between gap-2 border-b border-slate-50 py-1.5 last:border-0"
                  >
                    <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
                      {isWarning ? (
                        <AlertTriangle className="h-3 w-3 text-amber-500" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      )}
                      {CHECK_LABELS[key] ?? key}
                    </span>
                    <span
                      className={`shrink-0 text-right text-[10px] font-semibold ${
                        isWarning ? "text-amber-700" : "text-slate-700"
                      }`}
                    >
                      {isText
                        ? String(value)
                        : formatNumber(Number(value ?? 0))}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {corrections.length > 0 ? (
          <div className="mt-3 space-y-2">
            {corrections.map((correction, index) => (
              <div
                key={index}
                className="rounded-lg border border-amber-200 bg-amber-50/70 p-3"
              >
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <div>
                    <p className="text-[11px] font-semibold text-amber-800">
                      Koreksi nilai ×
                      {formatNumber(Number(correction.additional_multiplier ?? 1))} pada{" "}
                      {Array.isArray(correction.years)
                        ? correction.years.join(", ")
                        : "—"}{" "}
                      · {formatNumber(Number(correction.rows ?? 0))} baris
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-amber-700">
                      {String(correction.reason ?? "")}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {audit.units ? (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {Object.entries(audit.units).map(([key, value]) => (
              <div
                key={key}
                className="rounded-lg border border-slate-100 bg-white p-2.5"
              >
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                  {key}
                </p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-slate-600">
                  {value}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
