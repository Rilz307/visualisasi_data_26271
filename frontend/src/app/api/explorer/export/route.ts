import { exportCsv } from "@/lib/dataService";
import { filtersFromRequest, queryParams } from "@/lib/apiParams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  const params = queryParams(request);
  const spec = filtersFromRequest(request);
  const csv = exportCsv(spec, {
    search: params.get("search") ?? "",
    sorting: params.get("sorting") ?? "",
  });
  const year = spec.tahun === null ? "semua" : String(spec.tahun);
  const filename = `kkp_produksi_${year}.csv`.replace(/[^A-Za-z0-9_.-]/g, "_");

  return new Response(`\ufeff${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
