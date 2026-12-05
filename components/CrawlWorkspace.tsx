"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  FileText,
  Gauge,
  Globe,
  Layers,
  Link2,
  Loader2,
  ScanSearch,
  Wrench,
  ExternalLink,
} from "lucide-react";
import TechLogo from "@/components/TechLogo";
import type {
  CrawlResult,
  CrawlTechCategory,
  CrawlTechItem,
} from "@/lib/types";

const CATEGORY_ORDER: CrawlTechCategory[] = [
  "CMS",
  "E-commerce",
  "Framework",
  "Library",
  "Language",
  "Server",
  "Analytics",
  "Other",
];

const TECH_SLUGS: Record<string, string> = {
  WordPress: "wordpress",
  WooCommerce: "woocommerce",
  Shopify: "shopify",
  Magento: "magento",
  Joomla: "joomla",
  Drupal: "drupal",
  Ghost: "ghost",
  Hugo: "gohugo",
  Jekyll: "jekyll",
  "Next.js": "nextdotjs",
  Nuxt: "nuxtdotjs",
  React: "react",
  Vue: "vuedotjs",
  Angular: "angular",
  Astro: "astro",
  Svelte: "svelte",
  SvelteKit: "svelte",
  Gatsby: "gatsby",
  Laravel: "laravel",
  Django: "django",
  "Ruby on Rails": "rubyonrails",
  "ASP.NET": "dotnet",
  Express: "express",
  PHP: "php",
  jQuery: "jquery",
  Bootstrap: "bootstrap",
  "Tailwind CSS": "tailwindcss",
  GSAP: "greensock",
  Nginx: "nginx",
  Apache: "apache",
  LiteSpeed: "litespeed",
  Cloudflare: "cloudflare",
  "Google Analytics 4": "googleanalytics",
  "Google Analytics (UA)": "googleanalytics",
  "Google Tag Manager": "googletagmanager",
  "Meta Pixel": "meta",
};

function techSlug(name: string): string {
  return TECH_SLUGS[name] ?? name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function kindLabel(kind: string): string {
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

function Card({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-[15px] font-bold tracking-tight text-ink">
        <span className="text-accent">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function statusChip(status: number | null) {
  if (status === null) {
    return (
      <span className="inline-flex shrink-0 rounded-full bg-negative/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-negative tabular-nums">
        failed
      </span>
    );
  }
  const tone =
    status === 200
      ? "bg-positive/10 text-positive"
      : status < 400
        ? "bg-warning/10 text-warning"
        : "bg-muted/10 text-muted";
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${tone}`}
    >
      {status}
    </span>
  );
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-card p-4">
      <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
        {label}
      </p>
      <div className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-ink tabular-nums">
        {value}
      </div>
      {sub && (
        <p className="mt-0.5 truncate font-mono text-[11px] text-muted">{sub}</p>
      )}
    </div>
  );
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-3 py-1.5">
      <span className="w-24 shrink-0 font-mono text-[11px] font-semibold tracking-wider text-muted uppercase">
        {label}
      </span>
      <span className="min-w-0 text-sm text-ink">{children}</span>
    </div>
  );
}

export default function CrawlWorkspace() {
  const [url, setUrl] = useState("");
  const [crawling, setCrawling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CrawlResult | null>(null);

  async function onCrawl(event: FormEvent) {
    event.preventDefault();
    const target = url.trim();
    if (!target || crawling) return;
    setCrawling(true);
    setError(null);
    try {
      const res = await fetch("/api/terminal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command: "check", target }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Request failed (${res.status})`;
        throw new Error(message);
      }
      setResult(data as CrawlResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Crawl failed — try again.");
      setResult(null);
    } finally {
      setCrawling(false);
    }
  }

  const techByCategory = result
    ? CATEGORY_ORDER.map((category) => ({
        category,
        items: result.technologies.filter((t) => t.category === category),
      })).filter((group) => group.items.length > 0)
    : [];

  const overview = result?.overview;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <form onSubmit={onCrawl} className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="crawl-url" className="sr-only">
            Site URL
          </label>
          <input
            id="crawl-url"
            type="text"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-14 w-full min-w-0 rounded-xl border border-line bg-card px-4 font-mono text-lg text-ink transition-shadow outline-none placeholder:text-muted/50 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)] sm:text-xl"
          />
        </div>
        <button
          type="submit"
          disabled={!url.trim() || crawling}
          className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-6 font-display text-base font-bold tracking-tight text-[#06231a] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {crawling ? (
            <Loader2 size={18} className="shrink-0 animate-spin" />
          ) : (
            <Globe size={18} className="shrink-0" />
          )}
          {crawling ? "Crawling…" : "Crawl"}
        </button>
      </form>

      {crawling && (
        <p className="flex items-center gap-2 font-mono text-sm text-muted" role="status">
          <Loader2 size={15} className="shrink-0 animate-spin text-accent" />
          Crawling the site and its internal pages…
        </p>
      )}

      {error && !crawling && (
        <p
          className="rounded-xl border border-negative/40 bg-card px-4 py-3 text-sm text-negative"
          role="alert"
        >
          {error}
        </p>
      )}

      {!result && !crawling && !error && (
        <p className="font-mono text-xs text-muted">
          Paste any site URL — NullPrint identifies what kind of site it is, the
          tech and versions behind it, its page language, and crawls its
          internal pages.
        </p>
      )}

      {result && overview && !crawling && (
        <>
          <div className="grid min-w-0 grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="HTTP status"
              value={overview.httpStatus}
              sub={overview.contentType ?? undefined}
            />
            <StatCard
              label="Response time"
              value={`${overview.responseMs} ms`}
              sub="main document"
            />
            <StatCard
              label="Page size"
              value={formatBytes(overview.pageSizeBytes)}
              sub="HTML document"
            />
            <StatCard
              label="Pages crawled"
              value={result.pages.length}
              sub={`${result.links.internal} internal links`}
            />
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <Card icon={<FileText size={17} />} title="Overview">
              {overview.title && (
                <p className="text-base font-semibold text-ink">{overview.title}</p>
              )}
              <a
                href={overview.finalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block font-mono text-xs break-all text-accent hover:underline"
              >
                {overview.finalUrl}
              </a>
              {overview.description && (
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {overview.description}
                </p>
              )}
              <div className="mt-3 divide-y divide-line/60">
                <MetaRow label="Language">
                  {overview.pageLang ?? (
                    <span className="text-muted">not declared</span>
                  )}
                </MetaRow>
                <MetaRow label="Generator">
                  {overview.generator ?? (
                    <span className="text-muted">not disclosed</span>
                  )}
                </MetaRow>
                <MetaRow label="Canonical">
                  {overview.canonicalUrl ? (
                    <span className="font-mono text-xs break-all">
                      {overview.canonicalUrl}
                    </span>
                  ) : (
                    <span className="text-muted">none</span>
                  )}
                </MetaRow>
                <MetaRow label="Favicon">
                  {overview.faviconUrl ? (
                    <span className="inline-flex min-w-0 items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={overview.faviconUrl}
                        alt=""
                        width={16}
                        height={16}
                        loading="lazy"
                        className="shrink-0 rounded-sm"
                      />
                      <span className="truncate font-mono text-xs">
                        {overview.faviconUrl}
                      </span>
                    </span>
                  ) : (
                    <span className="text-muted">none</span>
                  )}
                </MetaRow>
                <MetaRow label="Files">
                  <span className="inline-flex flex-wrap gap-1.5">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        overview.hasRobots
                          ? "bg-positive/10 text-positive"
                          : "bg-muted/10 text-muted"
                      }`}
                    >
                      robots.txt {overview.hasRobots ? "found" : "missing"}
                    </span>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        overview.hasSitemap
                          ? "bg-positive/10 text-positive"
                          : "bg-muted/10 text-muted"
                      }`}
                    >
                      sitemap.xml {overview.hasSitemap ? "found" : "missing"}
                    </span>
                  </span>
                </MetaRow>
              </div>
            </Card>

            <Card icon={<ScanSearch size={17} />} title="Site Kind">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex rounded-xl bg-accent-soft px-3.5 py-2 font-display text-xl font-extrabold tracking-tight text-accent ring-1 ring-accent/40">
                  {kindLabel(result.siteKind.kind)}
                </span>
                <span className="font-mono text-xs text-muted">
                  best match from page signals
                </span>
              </div>
              {result.siteKind.signals.length ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {result.siteKind.signals.map((signal) => (
                    <span
                      key={signal}
                      className="inline-flex rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[11px] text-muted"
                    >
                      {signal}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-4 font-mono text-xs text-muted">
                  No classification signals matched.
                </p>
              )}
            </Card>
          </div>

          <Card icon={<Wrench size={17} />} title="Technologies">
            {result.technologies.length ? (
              <div className="flex flex-col gap-5">
                {techByCategory.map((group) => (
                  <div key={group.category}>
                    <p className="pb-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                      {group.category}
                    </p>
                    <ul className="grid gap-2.5 sm:grid-cols-2">
                      {group.items.map((t: CrawlTechItem) => (
                        <li
                          key={t.name}
                          className="flex min-w-0 items-center gap-3 rounded-lg bg-paper px-3 py-2"
                        >
                          <TechLogo slug={techSlug(t.name)} name={t.name} size={30} />
                          <span className="min-w-0 flex-1">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-sm font-medium text-ink">
                                {t.name}
                              </span>
                              {t.version && (
                                <span className="shrink-0 rounded-full bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent tabular-nums">
                                  {t.version}
                                </span>
                              )}
                            </span>
                            <span className="block truncate font-mono text-[11px] text-muted">
                              {t.evidence}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-mono text-xs text-muted">
                No recognizable technology signatures.
              </p>
            )}
          </Card>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <Card icon={<Layers size={17} />} title="Pages Crawled">
              <div className="nice-scroll w-full overflow-x-auto">
                <table className="w-full font-mono text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="pr-3 pb-2 font-medium">URL</th>
                      <th className="pr-3 pb-2 font-medium">Status</th>
                      <th className="pb-2 font-medium">Title</th>
                      <th className="pb-2 pl-2 font-medium">
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.pages.map((page) => (
                      <tr
                        key={page.url}
                        className="border-b border-line/60 last:border-0"
                      >
                        <td className="max-w-[220px] truncate py-1.5 pr-3 text-accent">
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline"
                          >
                            {page.url}
                          </a>
                        </td>
                        <td className="py-1.5 pr-3">{statusChip(page.status)}</td>
                        <td className="max-w-[260px] truncate py-1.5 text-ink">
                          {page.title ?? <span className="text-muted">—</span>}
                        </td>
                        <td className="py-1.5 pl-2 text-right">
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${page.url}`}
                            title="Open page"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-line bg-paper text-muted transition-colors hover:border-accent hover:text-accent"
                          >
                            <ExternalLink size={12} />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card icon={<Link2 size={17} />} title="Link Profile">
              <div className="flex items-center gap-6">
                <div>
                  <p className="font-display text-2xl font-extrabold tracking-tight text-ink tabular-nums">
                    {result.links.internal}
                  </p>
                  <p className="font-mono text-[11px] text-muted">internal links</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-extrabold tracking-tight text-ink tabular-nums">
                    {result.links.external}
                  </p>
                  <p className="font-mono text-[11px] text-muted">external links</p>
                </div>
              </div>
              {result.links.externalHosts.length ? (
                <>
                  <p className="pt-4 pb-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                    Top external hosts
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.links.externalHosts.map((host) => (
                      <span
                        key={host}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper py-1 pr-1 pl-2.5 font-mono text-[11px] text-muted"
                      >
                        {host}
                        <a
                          href={`https://${host}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${host}`}
                          title={`Open ${host}`}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-line bg-card text-muted transition-colors hover:border-accent hover:text-accent"
                        >
                          <ExternalLink size={10} />
                        </a>
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <p className="pt-3 font-mono text-xs text-muted">
                  No external hosts linked.
                </p>
              )}
              <p className="flex items-center gap-1.5 pt-4 font-mono text-[11px] text-muted">
                <Gauge size={13} className="shrink-0 text-accent" />
                Counts are unique URLs found on the landing page.
              </p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
