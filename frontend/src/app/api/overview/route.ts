import { getOverview } from "@/lib/dataService";
import { filtersFromRequest } from "@/lib/apiParams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return Response.json(getOverview(filtersFromRequest(request)));
}
