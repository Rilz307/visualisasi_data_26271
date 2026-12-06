import { getMetadata } from "@/lib/dataService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json(getMetadata());
}
