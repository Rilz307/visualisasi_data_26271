import { getExplorer } from "@/lib/dataService";
import { filtersFromRequest, queryParams } from "@/lib/apiParams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  const params = queryParams(request);
  const page = Number(params.get("page") ?? "1");
  const pageSize = Number(params.get("page_size") ?? "50");
  return Response.json(
    getExplorer(filtersFromRequest(request), {
      page,
      page_size: pageSize,
      search: params.get("search") ?? "",
      sorting: params.get("sorting") ?? "",
    }),
  );
}
