import { getDeepDive } from "@/lib/dataService";
import { filtersFromRequest, queryParams } from "@/lib/apiParams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  const groupBy = queryParams(request).get("group_by") ?? "komoditas";
  return Response.json(getDeepDive(filtersFromRequest(request), groupBy));
}
