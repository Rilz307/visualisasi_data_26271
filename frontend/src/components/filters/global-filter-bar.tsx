"use client";

import { useMemo } from "react";
import { BarChart3, Banknote, Filter, RotateCcw, X } from "lucide-react";
import { useMetadata } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { MultiSelect, type SelectOption } from "@/components/ui/multi-select";
import { NativeSelect } from "@/components/ui/native-select";
import { Segmented } from "@/components/ui/segmented";
import { useFilterStore, type ArrayFilterKey } from "@/store/filterStore";
import type { Metric } from "@/lib/constants";
import { titleCase, truncate } from "@/lib/utils";

const FILTER_LABELS: Record<ArrayFilterKey, string> = {
  provinsi: "Provinsi",
  kabupaten: "Kabupaten/Kota",
  jenisUsaha: "Jenis Usaha",
  matra: "Matra",
  kelompok: "Kelompok Ikan",
  jenisIkan: "Jenis Ikan",
};

export function GlobalFilterBar() {
  const { metadata, error } = useMetadata();
  const tahun = useFilterStore((state) => state.tahun);
  const provinsi = useFilterStore((state) => state.provinsi);
  const kabupaten = useFilterStore((state) => state.kabupaten);
  const jenisUsaha = useFilterStore((state) => state.jenisUsaha);
  const matra = useFilterStore((state) => state.matra);
  const kelompok = useFilterStore((state) => state.kelompok);
  const jenisIkan = useFilterStore((state) => state.jenisIkan);
  const metric = useFilterStore((state) => state.metric);
  const setTahun = useFilterStore((state) => state.setTahun);
  const setMetric = useFilterStore((state) => state.setMetric);
  const setArray = useFilterStore((state) => state.setArray);
  const reset = useFilterStore((state) => state.reset);

  const yearOptions = useMemo(() => {
    const years = metadata?.years ?? [2025];
    return [
      { value: "all", label: "Semua tahun" },
      ...[...years].reverse().map((year) => ({ value: String(year), label: String(year) })),
    ];
  }, [metadata?.years]);

  const provinceOptions = useMemo<SelectOption[]>(
    () => (metadata?.provinces ?? []).map((value) => ({ value, label: titleCase(value) })),
    [metadata?.provinces],
  );

  const regencyOptions = useMemo<SelectOption[]>(() => {
    if (!metadata) return [];
    const rows = metadata.regencies.filter(
      (row) => provinsi.length === 0 || provinsi.includes(row.provinsi),
    );
    const seen = new Set<string>();
    return rows
      .filter((row) => {
        if (!row.kabupaten_kota || seen.has(row.kabupaten_kota)) return false;
        seen.add(row.kabupaten_kota);
        return true;
      })
      .sort((a, b) => a.kabupaten_kota.localeCompare(b.kabupaten_kota))
      .map((row) => ({
        value: row.kabupaten_kota,
        label: titleCase(row.kabupaten_kota),
        hint: provinsi.length === 0 ? titleCase(row.provinsi) : undefined,
      }));
  }, [metadata, provinsi]);

  const groupOptions = useMemo<SelectOption[]>(
    () => (metadata?.kelompok_ikan ?? []).map((value) => ({ value, label: titleCase(value) })),
    [metadata?.kelompok_ikan],
  );

  const speciesOptions = useMemo<SelectOption[]>(() => {
    if (!metadata) return [];
    const values =
      kelompok.length > 0
        ? Array.from(
            new Set(
              kelompok.flatMap(
                (group) => metadata.jenis_ikan_by_kelompok?.[group] ?? [],
              ),
            ),
          )
        : metadata.jenis_ikan;
    return [...values]
      .sort((a, b) => a.localeCompare(b))
      .map((value) => ({ value, label: titleCase(value) }));
  }, [metadata, kelompok]);

  const usahaOptions = useMemo<SelectOption[]>(
    () => (metadata?.jenis_usaha ?? []).map((value) => ({ value, label: value })),
    [metadata?.jenis_usaha],
  );
  const matraOptions = useMemo<SelectOption[]>(
    () => (metadata?.matra ?? []).map((value) => ({ value, label: value })),
    [metadata?.matra],
  );

  const filterCount =
    provinsi.length +
    kabupaten.length +
    jenisUsaha.length +
    matra.length +
    kelompok.length +
    jenisIkan.length +
    (metadata && tahun !== String(metadata.default_year) ? 1 : 0);

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (metadata && tahun !== String(metadata.default_year)) {
    activeChips.push({
      key: "tahun",
      label: `Tahun: ${tahun === "all" ? "Semua" : tahun}`,
      onRemove: () => setTahun(String(metadata.default_year)),
    });
  }
  const arrays: Record<ArrayFilterKey, string[]> = {
    provinsi,
    kabupaten,
    jenisUsaha,
    matra,
    kelompok,
    jenisIkan,
  };
  for (const key of Object.keys(arrays) as ArrayFilterKey[]) {
    for (const value of arrays[key]) {
      activeChips.push({
        key: `${key}:${value}`,
        label: `${FILTER_LABELS[key]}: ${truncate(titleCase(value), 26)}`,
        onRemove: () => {
          setArray(
            key,
            arrays[key].filter((item) => item !== value),
          );
          if (key === "provinsi") setArray("kabupaten", []);
        },
      });
    }
  }

  const handleProvinceChange = (values: string[]) => {
    setArray("provinsi", values);
    setArray("kabupaten", []);
  };

  const handleGroupChange = (values: string[]) => {
    setArray("kelompok", values);
    setArray("jenisIkan", []);
  };

  return (
    <div className="sticky top-16 z-30 border-b border-slate-200 bg-mist-50/95 backdrop-blur-md">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-2.5 lg:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-slate-500 shadow-sm ring-1 ring-slate-200">
              <Filter className="h-3.5 w-3.5" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Filter Global
            </span>
            {filterCount > 0 ? (
              <span className="rounded-full bg-teal-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {filterCount}
              </span>
            ) : null}
          </div>

          <Segmented<Metric>
            value={metric}
            onChange={setMetric}
            options={[
              {
                value: "volume",
                label: "Volume (Ton)",
                icon: <BarChart3 className="h-3 w-3" />,
              },
              {
                value: "nilai",
                label: "Nilai (Rp)",
                icon: <Banknote className="h-3 w-3" />,
              },
            ]}
          />

          <Button
            variant="ghost"
            size="sm"
            onClick={() => reset(metadata?.default_year)}
            disabled={filterCount === 0}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Tahun
            </label>
            <NativeSelect
              value={tahun}
              onChange={(event) => setTahun(event.target.value)}
              options={yearOptions}
              disabled={!metadata && !error}
              aria-label="Tahun referensi"
            />
          </div>
          <MultiSelect
            label="Provinsi"
            placeholder="Semua provinsi"
            options={provinceOptions}
            value={provinsi}
            onChange={handleProvinceChange}
            disabled={!metadata}
          />
          <MultiSelect
            label="Kabupaten/Kota"
            placeholder={provinsi.length ? "Semua kab/kota terpilih" : "Semua kab/kota"}
            options={regencyOptions}
            value={kabupaten}
            onChange={(values) => setArray("kabupaten", values)}
            disabled={!metadata || regencyOptions.length === 0}
            emptyText="Tidak ada kabupaten pada provinsi terpilih."
          />
          <MultiSelect
            label="Jenis Usaha"
            placeholder="Semua jenis usaha"
            options={usahaOptions}
            value={jenisUsaha}
            onChange={(values) => setArray("jenisUsaha", values)}
            disabled={!metadata}
          />
          <MultiSelect
            label="Matra"
            placeholder="Semua matra"
            options={matraOptions}
            value={matra}
            onChange={(values) => setArray("matra", values)}
            disabled={!metadata}
          />
          <MultiSelect
            label="Kelompok Ikan"
            placeholder="Semua kelompok"
            options={groupOptions}
            value={kelompok}
            onChange={handleGroupChange}
            disabled={!metadata}
          />
          <MultiSelect
            label="Jenis Ikan"
            placeholder={
              kelompok.length > 0 && speciesOptions.length === 0
                ? "Tidak tersedia"
                : "Semua jenis ikan"
            }
            options={speciesOptions}
            value={jenisIkan}
            onChange={(values) => setArray("jenisIkan", values)}
            disabled={!metadata || speciesOptions.length === 0}
            emptyText="Kelompok terpilih tidak memiliki rincian jenis ikan."
          />
        </div>

        {activeChips.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 shadow-sm transition-colors hover:border-rose-200 hover:text-rose-600"
              >
                {chip.label}
                <X className="h-2.5 w-2.5" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
