"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bug,
  CalendarClock,
  ExternalLink,
  Flame,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";

interface CveEntry {
  id: string;
  source: "KEV" | "NVD";
  vendor: string | null;
  product: string | null;
  title: string | null;
  description: string;
  published: string;
  dueDate: string | null;
  ransomware: boolean;
  severity: "Critical" | "High" | null;
  cvss: number | null;
  cwe: string | null;
  url: string;
}

interface CveFeed {
  kev: CveEntry[];
  recent: CveEntry[];
  fetchedAt: string;
  kevAvailable: boolean;
  nvdAvailable: boolean;
}

type SeverityFilter = "All" | "Critical" | "High" | "KEV";

const FILTERS: SeverityFilter[] = ["All", "Critical", "High", "KEV"];

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function matchesQuery(entry: CveEntry, query: string): boolean {
  if (!query) return true;
  const haystack = [
    entry.id,
    entry.vendor ?? "",
    entry.product ?? "",
    entry.title ?? "",
    entry.description,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function SeverityChip({ entry }: { entry: CveEntry }) {
  if (entry.severity === "Critical") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-negative/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-negative ring-1 ring-negative/30">
        CRITICAL
        {entry.cvss !== null && (
          <span className="tabular-nums">{entry.cvss.toFixed(1)}</span>
        )}
      </span>
    );
  }
  if (entry.severity === "High") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warning/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-warning ring-1 ring-warning/30">
        HIGH
        {entry.cvss !== null && (
          <span className="tabular-nums">{entry.cvss.toFixed(1)}</span>
        )}
      </span>
    );
  }
  return null;
}

function CveCard({ entry }: { entry: CveEntry }) {
  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold break-all text-accent">
            {entry.id}
          </span>
          <span
            className={`inline-flex shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${
              entry.source === "KEV"
                ? "bg-accent-soft text-accent ring-1 ring-accent/40"
                : "bg-muted/10 text-muted ring-1 ring-line"
            }`}
          >
            {entry.source === "KEV" ? "CISA KEV" : "NVD"}
          </span>
          <SeverityChip entry={entry} />
        </div>
        <a
          href={entry.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${entry.id} on NVD`}
          className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:text-ink"
        >
          <ExternalLink size={14} />
        </a>
      </div>

      {(entry.vendor || entry.product) && (
        <p className="mt-2.5 truncate font-mono text-[11px] tracking-wider text-muted uppercase">
          {[entry.vendor, entry.product].filter(Boolean).join(" · ")}
        </p>
      )}

      {entry.title && (
        <h3 className="mt-2 font-display text-[15px] leading-snug font-bold tracking-tight text-ink">
          {entry.title}
        </h3>
      )}

      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">
        {entry.description}
      </p>

      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-4 font-mono text-[11px] text-muted">
        <span className="tabular-nums">{formatDate(entry.published)}</span>
        {entry.cwe && (
          <span className="rounded-full bg-muted/10 px-2 py-0.5 font-semibold">
            {entry.cwe}
          </span>
        )}
        {entry.ransomware && (
          <span className="inline-flex items-center gap-1 rounded-full bg-negative/10 px-2 py-0.5 font-semibold text-negative">
            <Flame size={11} />
            Ransomware: known
          </span>
        )}
        {entry.dueDate && (
          <span className="inline-flex items-center gap-1">
            <CalendarClock size={11} />
            Due {formatDate(entry.dueDate)}
          </span>
        )}
      </div>
    </article>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-line bg-card p-4 sm:p-5" aria-hidden="true">
      <div className="h-4 w-2/3 animate-pulse rounded bg-muted/15" />
      <div className="mt-3 h-3 w-1/3 animate-pulse rounded bg-muted/10" />
      <div className="mt-3 space-y-2">
        <div className="h-3 w-full animate-pulse rounded bg-muted/10" />
        <div className="h-3 w-full animate-pulse rounded bg-muted/10" />
        <div className="h-3 w-4/5 animate-pulse rounded bg-muted/10" />
      </div>
      <div className="mt-4 h-3 w-1/2 animate-pulse rounded bg-muted/10" />
    </div>
  );
}

export default function CveWorkspace() {
  const [feed, setFeed] = useState<CveFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SeverityFilter>("All");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/cve");
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok || data === null || typeof data !== "object") {
        const message =
          data !== null &&
          typeof data === "object" &&
          "error" in data &&
          typeof (data as { error: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Failed to load CVE feeds — try again.";
        throw new Error(message);
      }
      setFeed(data as CveFeed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load CVE feeds — try again.");
      setFeed(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const normalizedQuery = query.trim().toLowerCase();

  const visibleKev = useMemo(
    () =>
      feed
        ? feed.kev.filter((entry) => matchesQuery(entry, normalizedQuery))
        : [],
    [feed, normalizedQuery],
  );

  const visibleRecent = useMemo(() => {
    if (!feed) return [];
    return feed.recent.filter((entry) => {
      if (filter === "Critical" && entry.severity !== "Critical") return false;
      if (filter === "High" && entry.severity !== "High") return false;
      return matchesQuery(entry, normalizedQuery);
    });
  }, [feed, filter, normalizedQuery]);

  const showKev = filter === "All" || filter === "KEV";
  const showRecent = filter !== "KEV";

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <p className="max-w-[68ch] text-sm leading-relaxed text-muted">
        Vulnerabilities that matter right now: flaws CISA confirms are being
        actively exploited, plus the most severe CVEs published in the last
        30 days.
      </p>

      {/* Stats */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-sm text-muted">
        <span className="inline-flex items-center gap-2">
          <Flame size={15} className="shrink-0 text-negative" />
          <span>
            <span className="font-semibold text-ink tabular-nums">
              {feed ? feed.kev.length : "—"}
            </span>{" "}
            actively exploited (KEV)
          </span>
        </span>
        <span className="inline-flex items-center gap-2">
          <ShieldAlert size={15} className="shrink-0 text-warning" />
          <span>
            <span className="font-semibold text-ink tabular-nums">
              {feed ? feed.recent.length : "—"}
            </span>{" "}
            recent critical / high
          </span>
        </span>
        {feed && (
          <span className="text-xs">
            feeds updated {formatDate(feed.fetchedAt)}
            {!feed.nvdAvailable && " · NVD unavailable — showing KEV only"}
            {!feed.kevAvailable && " · KEV unavailable — showing NVD only"}
          </span>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
          />
          <label htmlFor="cve-filter" className="sr-only">
            Filter CVEs
          </label>
          <input
            id="cve-filter"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter by CVE id, vendor, product, keyword…"
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full min-w-0 rounded-xl border border-line bg-card pr-4 pl-10 text-sm text-ink transition-shadow outline-none placeholder:text-muted/60 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by severity">
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f)}
                className={`cursor-pointer rounded-full px-3 py-1.5 font-mono text-xs transition-colors ${
                  active
                    ? "bg-accent font-semibold text-white dark:text-[#0a0b0d]"
                    : "text-muted ring-1 ring-line hover:text-ink"
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <>
          <p className="flex items-center gap-2 font-mono text-sm text-muted" role="status">
            <Loader2 size={15} className="shrink-0 animate-spin text-accent" />
            Loading CVE feeds…
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="rounded-2xl border border-negative/40 bg-card px-5 py-4">
          <p className="text-sm text-negative" role="alert">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {/* KEV section */}
      {feed && !loading && showKev && (
        <section aria-label="Actively exploited vulnerabilities" className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-ink">
            <Bug size={17} className="shrink-0 text-accent" />
            Actively exploited — CISA KEV
            <span className="font-mono text-xs font-medium text-muted tabular-nums">
              {visibleKev.length}
            </span>
          </h2>
          {visibleKev.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleKev.map((entry) => (
                <CveCard key={entry.id} entry={entry} />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              No KEV entries match the current filter.
            </p>
          )}
        </section>
      )}

      {/* Recent section */}
      {feed && !loading && showRecent && (
        <section aria-label="Recent critical and high severity CVEs" className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-ink">
            <ShieldAlert size={17} className="shrink-0 text-accent" />
            Recent critical &amp; high — NVD
            <span className="font-mono text-xs font-medium text-muted tabular-nums">
              {visibleRecent.length}
            </span>
          </h2>
          {visibleRecent.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleRecent.map((entry) => (
                <CveCard key={entry.id} entry={entry} />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              No recent CVEs match the current filter.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
