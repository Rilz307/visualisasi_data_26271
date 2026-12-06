"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import type { ZodType } from "zod";
import { apiGet, buildQuery, filterParamsFromState, type QueryValue } from "@/lib/api";
import { useFilterStore } from "@/store/filterStore";

export function useDashboardData<T>(
  path: string,
  schema: ZodType<T>,
  extra: Record<string, QueryValue> = {},
) {
  const tahun = useFilterStore((state) => state.tahun);
  const provinsi = useFilterStore((state) => state.provinsi);
  const kabupaten = useFilterStore((state) => state.kabupaten);
  const jenisUsaha = useFilterStore((state) => state.jenisUsaha);
  const matra = useFilterStore((state) => state.matra);
  const kelompok = useFilterStore((state) => state.kelompok);
  const jenisIkan = useFilterStore((state) => state.jenisIkan);

  const params = {
    ...filterParamsFromState({
      tahun,
      provinsi,
      kabupaten,
      jenisUsaha,
      matra,
      kelompok,
      jenisIkan,
    }),
    ...extra,
  };

  const key = `${path}${buildQuery(params)}`;

  const { data, error, isLoading, isValidating, mutate } = useSWR(
    key,
    () => apiGet(path, schema, params),
    {
      keepPreviousData: true,
      revalidateOnFocus: false,
      dedupingInterval: 1200,
      shouldRetryOnError: false,
    },
  );

  return {
    data: data ?? null,
    error: (error as Error) ?? null,
    isLoading: isLoading && !data,
    isValidating,
    refresh: mutate,
  };
}

export function useDebounce<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
