"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { apiGet } from "@/lib/api";
import { API_BASE } from "@/lib/constants";
import { MetadataSchema, type Metadata } from "@/lib/schemas";
import { useFilterStore, type ArrayFilterKey } from "@/store/filterStore";
import type { Metric } from "@/lib/constants";

type MetadataContextValue = {
  metadata: Metadata | null;
  isLoading: boolean;
  error: Error | null;
  refresh: () => void;
};

const MetadataContext = createContext<MetadataContextValue>({
  metadata: null,
  isLoading: true,
  error: null,
  refresh: () => undefined,
});

const URL_KEYS: Record<ArrayFilterKey, string> = {
  provinsi: "provinsi",
  kabupaten: "kabupaten",
  jenisUsaha: "usaha",
  matra: "matra",
  kelompok: "kelompok",
  jenisIkan: "ikan",
};

function parseUrlFilters(): {
  patch: Partial<{
    tahun: string;
    provinsi: string[];
    kabupaten: string[];
    jenisUsaha: string[];
    matra: string[];
    kelompok: string[];
    jenisIkan: string[];
    metric: Metric;
  }>;
  hasYear: boolean;
} {
  if (typeof window === "undefined") return { patch: {}, hasYear: false };
  const params = new URLSearchParams(window.location.search);
  const patch: ReturnType<typeof parseUrlFilters>["patch"] = {};
  const year = params.get("tahun");
  if (year) patch.tahun = year;
  for (const key of Object.keys(URL_KEYS) as ArrayFilterKey[]) {
    const raw = params.get(URL_KEYS[key]);
    if (raw) patch[key] = raw.split("|").filter(Boolean);
  }
  const metric = params.get("metric");
  if (metric === "volume" || metric === "nilai") patch.metric = metric;
  return { patch, hasYear: Boolean(year) };
}

export function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const hydrated = useRef(false);
  const yearFromUrl = useRef(false);
  const { data, error, isLoading, mutate } = useSWR(
    `${API_BASE}/metadata`,
    async (url: string) => {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Metadata API gagal (HTTP ${response.status})`);
      const payload = await response.json();
      return MetadataSchema.parse(payload);
    },
    {
      revalidateOnFocus: false,
      dedupingInterval: 5000,
    },
  );

  const metadata = data ?? null;

  // Hydrate filters from URL on the first client render.
  useEffect(() => {
    if (hydrated.current) return;
    const { patch, hasYear } = parseUrlFilters();
    if (Object.keys(patch).length > 0) {
      useFilterStore.getState().hydrate(patch);
    }
    yearFromUrl.current = hasYear;
    hydrated.current = true;
  }, []);

  // Align the year with the dataset's actual default once metadata arrives.
  useEffect(() => {
    if (!metadata) return;
    const store = useFilterStore.getState();
    if (!yearFromUrl.current) {
      if (store.tahun !== String(metadata.default_year)) {
        store.setTahun(String(metadata.default_year));
      }
      return;
    }
    if (store.tahun !== "all" && !metadata.years.includes(Number(store.tahun))) {
      store.setTahun(String(metadata.default_year));
    }
  }, [metadata]);

  // Keep the URL in sync so filters survive page navigation and can be shared.
  const tahun = useFilterStore((state) => state.tahun);
  const provinsi = useFilterStore((state) => state.provinsi);
  const kabupaten = useFilterStore((state) => state.kabupaten);
  const jenisUsaha = useFilterStore((state) => state.jenisUsaha);
  const matra = useFilterStore((state) => state.matra);
  const kelompok = useFilterStore((state) => state.kelompok);
  const jenisIkan = useFilterStore((state) => state.jenisIkan);
  const metric = useFilterStore((state) => state.metric);

  useEffect(() => {
    if (!hydrated.current || typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (tahun) params.set("tahun", tahun);
    const arrays: Record<ArrayFilterKey, string[]> = {
      provinsi,
      kabupaten,
      jenisUsaha,
      matra,
      kelompok,
      jenisIkan,
    };
    for (const key of Object.keys(URL_KEYS) as ArrayFilterKey[]) {
      const value = arrays[key];
      if (value.length > 0) params.set(URL_KEYS[key], value.join("|"));
    }
    if (metric !== "volume") params.set("metric", metric);
    const query = params.toString();
    const nextUrl = `${pathname}${query ? `?${query}` : ""}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [tahun, provinsi, kabupaten, jenisUsaha, matra, kelompok, jenisIkan, metric, pathname]);

  const value = useMemo<MetadataContextValue>(
    () => ({
      metadata,
      isLoading,
      error: (error as Error) ?? null,
      refresh: () => void mutate(),
    }),
    [metadata, isLoading, error, mutate],
  );

  return <MetadataContext.Provider value={value}>{children}</MetadataContext.Provider>;
}

export function useMetadata() {
  return useContext(MetadataContext);
}
