import { getCurrentUser } from "@/lib/auth/dal";
import { toLocalISODate, todayInTimeZone } from "@/lib/dates";
import { toCsv } from "@/lib/export/csv";
import { buildCsvExport, buildJsonExport, isCsvViewId } from "@/lib/export/data";

/**
 * Data export (plan F7 §5): GET ?format=json — everything; ?format=csv&tabulka=<view> — one table for Excel.
 * The session is checked here even though proxy.ts already redirects without one; every query below runs
 * as the user (RLS, aal2). Nothing is logged, nothing is cached.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nie si prihlásený.", { status: 401, headers: { "Cache-Control": "no-store" } });

  const params = new URL(request.url).searchParams;
  const format = params.get("format");
  const date = toLocalISODate(todayInTimeZone());
  const headers = (type: string, filename: string) => ({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  });

  try {
    if (format === "json") {
      const body = await buildJsonExport(process.env.APP_VERSION ?? "—", new Date().toISOString());
      return new Response(JSON.stringify(body, null, 2), {
        headers: headers("application/json; charset=utf-8", `life-dashboard-${date}.json`),
      });
    }
    const view = params.get("tabulka") ?? "";
    if (format === "csv" && isCsvViewId(view)) {
      const { headers: columns, rows } = await buildCsvExport(view);
      return new Response(toCsv(columns, rows), {
        headers: headers("text/csv; charset=utf-8", `life-dashboard-${view}-${date}.csv`),
      });
    }
  } catch {
    const failed = { status: 500, headers: { "Cache-Control": "no-store" } };
    return new Response("Export sa nepodaril. Skús to znova.", failed);
  }
  return new Response("Neznámy formát exportu.", { status: 400, headers: { "Cache-Control": "no-store" } });
}
