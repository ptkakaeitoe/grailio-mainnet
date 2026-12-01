import { toFeed } from "@/lib/activity";
import { feedLogs, syncFeed } from "@/lib/chain-logs";

/**
 * The latest card sales and pack openings across Grailio: /api/analysis.
 * Read from a small shared index of public on-chain logs (lib/chain-logs.ts).
 */
export async function GET() {
  try {
    const sync = await syncFeed();
    if (sync.error && !(await feedLogs("opens")).length && !(await feedLogs("sales")).length) throw new Error(sync.error);
    const [sales, opens] = await Promise.all([feedLogs("sales"), feedLogs("opens")]);
    return Response.json(
      { sales: toFeed(sales), opens: toFeed(opens), behind: Boolean(sync.behind) },
      // While catching up, no caching, so each poll moves the index on.
      { headers: { "Cache-Control": sync.behind ? "no-store" : "public, s-maxage=15, stale-while-revalidate=60" } },
    );
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Feed unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
