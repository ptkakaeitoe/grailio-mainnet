"use client";

import { ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatUnits } from "viem";

import { RARITY_DOT, cn } from "@/components/clean-ui";
import type { FeedItem } from "@/lib/activity";
import { explorerUrl } from "@/lib/chain";
import { tickerForAsset } from "@/lib/collect-packs";
import { RARITY_NAMES } from "@/lib/contracts";
import { tokenAmount } from "@/lib/format-amount";
import { PACK_DECIMALS } from "@/lib/tokens";

type Feed = { sales: FeedItem[]; opens: FeedItem[]; behind?: boolean };

const usd = (raw?: string) => {
  const n = raw ? Number(formatUnits(BigInt(raw), PACK_DECIMALS)) : 0;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const price = (i: FeedItem) => (i.inAvax ? `${tokenAmount(Number(formatUnits(BigInt(i.amount ?? "0"), 18)))} BNB` : usd(i.amount));
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const when = (t: number) => {
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

function Wallet({ address }: { address: string }) {
  return <Link href={`/u/${address}`} className="hover:text-black hover:underline hover:underline-offset-4">{short(address)}</Link>;
}

function Row({ item, children, value }: { item: FeedItem; children: React.ReactNode; value: string }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate">{children}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          {item.kind === "sale" && item.seller ? <><Wallet address={item.seller} /> → <Wallet address={item.wallet} /></> : <Wallet address={item.wallet} />}
          <a href={`${explorerUrl}/tx/${item.tx}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:text-black" aria-label={`Transaction, ${when(item.time)}`}>
            · {when(item.time)} <ArrowUpRightIcon weight="bold" className="size-3" aria-hidden="true" />
          </a>
        </span>
      </span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </li>
  );
}

function Section({ title, count, children, empty, state }: { title: string; count?: number; children: React.ReactNode; empty: string; state: "loading" | "error" | "ready" }) {
  return (
    <section className="min-w-0" aria-labelledby={`${title}-title`}>
      <div className="flex items-baseline justify-between border-b border-border pb-3">
        <h2 id={`${title}-title`} className="text-[22px] leading-[1.3] font-normal tracking-tight">{title}</h2>
        {count !== undefined && <span className="text-sm text-muted tabular-nums">{count}</span>}
      </div>
      {state === "loading" && <p className="py-3 text-sm text-muted" role="status">Loading…</p>}
      {state === "error" && <p className="py-3 text-sm text-muted" role="status">Unavailable right now.</p>}
      {state === "ready" && (count ? <ul className="divide-y divide-border">{children}</ul> : <p className="py-3 text-sm text-muted">{empty}</p>)}
    </section>
  );
}

/** Polls /api/analysis: every 30 s, or every 5 s while the index is still catching up. */
function useFeed() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch("/api/analysis")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((body: Feed) => { if (!cancelled) { setFeed(body); setError(false); } })
        .catch(() => { if (!cancelled) setError(true); });
    void load();
    const timer = setInterval(load, feed?.behind ? 5_000 : 30_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [feed?.behind]);
  return { feed, error };
}

const openTitle = (i: FeedItem) => `${RARITY_NAMES[i.rarity ?? 0]} ${tickerForAsset(i.asset ?? 0) ?? ""}`.trim();

/** Home page: the three latest sales and openings, one line each. Renders nothing until there's something to show. */
export function HomeFeed({ className }: { className?: string }) {
  const { feed } = useFeed();
  const sales = feed?.sales.slice(0, 3) ?? [];
  const opens = feed?.opens.slice(0, 3) ?? [];
  if (!sales.length && !opens.length) return null;
  const column = (title: string, items: FeedItem[], line: (i: FeedItem) => React.ReactNode, value: (i: FeedItem) => string) => (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between border-b border-border pb-2 text-sm text-muted">
        <span>{title}</span>
      </div>
      {items.length ? (
        <ul className="divide-y divide-border">
          {items.map((i) => (
            <li key={i.id}>
              <a href={`${explorerUrl}/tx/${i.tx}`} target="_blank" rel="noreferrer" className="group flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 truncate group-hover:underline group-hover:underline-offset-4">{line(i)}</span>
                <span className="shrink-0 text-[13px] text-muted">{when(i.time)}</span>
                <span className="w-20 shrink-0 text-right tabular-nums">{value(i)}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2.5 text-sm text-muted">Nothing yet.</p>
      )}
    </div>
  );
  return (
    <section aria-label="Latest activity" className={cn("grid gap-8 desk:grid-cols-2 desk:gap-12", className)}>
      {column("Latest sales", sales, (i) => <>Card #{i.cardId}</>, price)}
      {column("Latest openings", opens, (i) => (
        <><span className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: RARITY_DOT[i.rarity ?? 0] }} aria-hidden="true" />{openTitle(i)} · #{i.cardId}</>
      ), (i) => usd(i.usdc))}
    </section>
  );
}

/** App-wide feed: the latest card sales on the market and the latest pack openings (from /api/analysis). */
export function AnalysisView() {
  const { feed, error } = useFeed();

  const state = feed ? "ready" : error ? "error" : "loading";
  const sales = feed?.sales ?? [];
  const opens = feed?.opens ?? [];

  return (
    <div className="py-8 desk:py-12">
      <h1 className="text-[clamp(28px,3.5vw,44px)] leading-[1.1] font-light tracking-[-0.02em]">Analysis</h1>
      {feed?.behind && <p className="mt-2 text-sm text-muted" role="status">Still reading older blocks. More appears shortly.</p>}
      <div className="mt-8 grid gap-10 desk:grid-cols-2 desk:gap-12">
        <Section title="Market sales" count={feed ? sales.length : undefined} empty="No sales yet." state={state}>
          {sales.map((i) => (
            <Row key={i.id} item={i} value={price(i)}>Card #{i.cardId}</Row>
          ))}
        </Section>
        <Section title="Pack openings" count={feed ? opens.length : undefined} empty="No packs opened yet." state={state}>
          {opens.map((i) => (
            <Row key={i.id} item={i} value={usd(i.usdc)}>
              <span className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: RARITY_DOT[i.rarity ?? 0] }} aria-hidden="true" />
              {openTitle(i)} · card #{i.cardId}
            </Row>
          ))}
        </Section>
      </div>
    </div>
  );
}
