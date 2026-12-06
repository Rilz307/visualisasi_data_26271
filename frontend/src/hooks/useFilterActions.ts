"use client";

import { useCallback } from "react";
import { useMetadata } from "@/components/providers";
import { useFilterStore } from "@/store/filterStore";

export function useFilterActions() {
  const { metadata } = useMetadata();
  const setArray = useFilterStore((state) => state.setArray);
  const reset = useFilterStore((state) => state.reset);
  const setTahun = useFilterStore((state) => state.setTahun);

  const selectProvince = useCallback(
    (province: string) => {
      setArray("provinsi", province ? [province] : []);
      setArray("kabupaten", []);
    },
    [setArray],
  );

  const toggleProvince = useCallback(
    (province: string) => {
      const current = useFilterStore.getState().provinsi;
      const next = current.includes(province)
        ? current.filter((item) => item !== province)
        : [...current, province];
      setArray("provinsi", next);
      setArray("kabupaten", []);
    },
    [setArray],
  );

  const selectCommodity = useCallback(
    (commodity: string) => {
      if (!commodity) return;
      if (metadata?.kelompok_ikan.includes(commodity)) {
        setArray("kelompok", [commodity]);
        setArray("jenisIkan", []);
        return;
      }
      if (metadata?.jenis_ikan.includes(commodity)) {
        setArray("jenisIkan", [commodity]);
        return;
      }
      // Multi-species labels such as "TUNA SIRIP KUNING; MADIDIHANG" are kept
      // intact by the backend and can be selected directly.
      setArray("jenisIkan", [commodity]);
    },
    [metadata?.jenis_ikan, metadata?.kelompok_ikan, setArray],
  );

  const selectRegency = useCallback(
    (regency: string, province?: string) => {
      if (province) setArray("provinsi", [province]);
      setArray("kabupaten", regency ? [regency] : []);
    },
    [setArray],
  );

  const resetAll = useCallback(() => {
    reset(metadata?.default_year);
  }, [metadata?.default_year, reset]);

  const setYear = useCallback(
    (year: number | string) => {
      setTahun(String(year));
    },
    [setTahun],
  );

  return {
    metadata,
    selectProvince,
    toggleProvince,
    selectCommodity,
    selectRegency,
    resetAll,
    setYear,
  };
}
