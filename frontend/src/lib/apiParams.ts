import { parseFilters, type FilterSpec } from "@/lib/dataService";

/** Reads the global filter query string shared by every analytics endpoint. */
export function filtersFromRequest(request: Request): FilterSpec {
  const params = new URL(request.url).searchParams;
  return parseFilters({
    tahun: params.get("tahun"),
    provinsi: params.get("provinsi"),
    kabupaten: params.get("kabupaten"),
    jenis_usaha: params.get("jenis_usaha"),
    sub_sector: params.get("sub_sector"),
    matra: params.get("matra"),
    kelompok: params.get("kelompok"),
    jenis_ikan: params.get("jenis_ikan"),
  });
}

export function queryParams(request: Request): URLSearchParams {
  return new URL(request.url).searchParams;
}

export function jsonResponse(payload: unknown): Response {
  return Response.json(payload);
}
