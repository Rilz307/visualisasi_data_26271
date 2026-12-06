"use client";

import { create } from "zustand";
import type { Metric } from "@/lib/constants";

export type ArrayFilterKey =
  | "provinsi"
  | "kabupaten"
  | "jenisUsaha"
  | "matra"
  | "kelompok"
  | "jenisIkan";

export interface FilterState {
  tahun: string;
  provinsi: string[];
  kabupaten: string[];
  jenisUsaha: string[];
  matra: string[];
  kelompok: string[];
  jenisIkan: string[];
  metric: Metric;
  setTahun: (tahun: string) => void;
  setMetric: (metric: Metric) => void;
  setArray: (key: ArrayFilterKey, values: string[]) => void;
  clearArray: (key: ArrayFilterKey) => void;
  reset: (defaultYear?: number) => void;
  hydrate: (values: Partial<Pick<FilterState, "tahun" | "provinsi" | "kabupaten" | "jenisUsaha" | "matra" | "kelompok" | "jenisIkan" | "metric">>) => void;
}

const initial = {
  tahun: "2025",
  provinsi: [] as string[],
  kabupaten: [] as string[],
  jenisUsaha: [] as string[],
  matra: [] as string[],
  kelompok: [] as string[],
  jenisIkan: [] as string[],
  metric: "volume" as Metric,
};

export const useFilterStore = create<FilterState>((set) => ({
  ...initial,
  setTahun: (tahun) => set({ tahun }),
  setMetric: (metric) => set({ metric }),
  setArray: (key, values) =>
    set({
      [key]: values,
    } as unknown as Partial<FilterState>),
  clearArray: (key) =>
    set({
      [key]: [],
    } as unknown as Partial<FilterState>),
  reset: (defaultYear) =>
    set({
      ...initial,
      tahun: defaultYear ? String(defaultYear) : initial.tahun,
    }),
  hydrate: (values) =>
    set({
      ...initial,
      ...values,
    }),
}));

export const filterArrayKeys: ArrayFilterKey[] = [
  "provinsi",
  "kabupaten",
  "jenisUsaha",
  "matra",
  "kelompok",
  "jenisIkan",
];
