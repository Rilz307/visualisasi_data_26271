import type { ZodType } from "zod";
import { API_BASE } from "@/lib/constants";

export type QueryValue = string | number | string[] | null | undefined;

export class ApiError extends Error {
  status?: number;
  details?: unknown;

  constructor(message: string, status?: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function buildQuery(params: Record<string, QueryValue> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      search.set(key, value.join("|"));
    } else if (String(value).length > 0) {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function apiGet<T>(
  path: string,
  schema: ZodType<T>,
  params: Record<string, QueryValue> = {},
  signal?: AbortSignal,
): Promise<T> {
  const url = `${API_BASE}${path}${buildQuery(params)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(
      "Tidak dapat terhubung ke backend FastAPI. Pastikan server berjalan di port 8000.",
    );
  }

  if (!response.ok) {
    let details: unknown = null;
    try {
      details = await response.json();
    } catch {
      details = await response.text();
    }
    const detail =
      typeof details === "object" && details !== null && "detail" in details
        ? String((details as { detail?: unknown }).detail)
        : `HTTP ${response.status}`;
    throw new ApiError(`Permintaan API gagal: ${detail}`, response.status, details);
  }

  const payload = await response.json();
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const summary = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(" · ");
    throw new ApiError(
      `Response API tidak sesuai schema: ${summary}`,
      response.status,
      parsed.error.issues,
    );
  }
  return parsed.data;
}

export function exportUrl(
  params: Record<string, QueryValue>,
  search = "",
  sorting = "",
): string {
  return `${API_BASE}/explorer/export${buildQuery({
    ...params,
    search,
    sorting,
  })}`;
}

export function filterParamsFromState(state: {
  tahun: string;
  provinsi: string[];
  kabupaten: string[];
  jenisUsaha: string[];
  matra: string[];
  kelompok: string[];
  jenisIkan: string[];
}): Record<string, QueryValue> {
  return {
    tahun: state.tahun,
    provinsi: state.provinsi,
    kabupaten: state.kabupaten,
    jenis_usaha: state.jenisUsaha,
    matra: state.matra,
    kelompok: state.kelompok,
    jenis_ikan: state.jenisIkan,
  };
}
