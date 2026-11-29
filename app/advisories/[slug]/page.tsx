import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { advisories, getAdvisory } from "@/data/advisories";
import SeverityBadge from "@/components/SeverityBadge";

export function generateStaticParams() {
  return advisories.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const advisory = getAdvisory(slug);
  if (!advisory) return { title: "Advisory not found — NullPrint" };
  return {
    title: `${advisory.title} — NullPrint Advisories`,
    description: advisory.summary,
  };
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 min-w-0">
      <h2 className="font-display text-lg font-bold tracking-tight text-ink">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default async function AdvisoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const advisory = getAdvisory(slug);
  if (!advisory) notFound();

  const index = advisories.findIndex((a) => a.slug === slug);
  const prev = index > 0 ? advisories[index - 1] : null;
  const next = index < advisories.length - 1 ? advisories[index + 1] : null;

  return (
    <article className="min-w-0">
      <Link
        href="/advisories"
        className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        All advisories
      </Link>

      <header className="mt-5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={advisory.severity} />
          <span className="font-mono text-[11px] tracking-wider text-muted uppercase">
            {advisory.category}
          </span>
        </div>
        <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          {advisory.title}
        </h1>
        <p className="mt-3 max-w-[68ch] text-[15px] leading-relaxed text-muted">
          {advisory.summary}
        </p>
      </header>

      <Section title="Overview">
        <div className="flex flex-col gap-3">
          {advisory.overview.map((paragraph, i) => (
            <p
              key={i}
              className="max-w-[68ch] text-[15px] leading-relaxed text-ink/90"
            >
              {paragraph}
            </p>
          ))}
        </div>
      </Section>

      <Section title="How it is detected">
        <ul className="flex max-w-[68ch] flex-col gap-2">
          {advisory.detection.map((item, i) => (
            <li
              key={i}
              className="flex min-w-0 gap-2.5 text-sm leading-relaxed text-ink/90"
            >
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Remediation">
        <ol className="flex max-w-[68ch] flex-col gap-2.5">
          {advisory.remediation.map((item, i) => (
            <li key={i} className="flex min-w-0 gap-3 text-sm leading-relaxed text-ink/90">
              <span className="shrink-0 font-mono text-xs font-semibold text-accent tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ol>
      </Section>

      {/* Minimalist source attribution */}
      <section className="mt-10 border-t border-line pt-5">
        <h2 className="font-mono text-[11px] font-semibold tracking-wider text-muted uppercase">
          Source
        </h2>
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {advisory.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1.5 text-sm text-accent hover:underline"
              >
                <span className="min-w-0 truncate">{source.label}</span>
                <ArrowUpRight size={14} className="shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Prev / next */}
      <nav
        aria-label="More advisories"
        className="mt-10 flex min-w-0 items-center justify-between gap-3 border-t border-line pt-5"
      >
        {prev ? (
          <Link
            href={`/advisories/${prev.slug}`}
            className="inline-flex min-w-0 items-center gap-1.5 font-mono text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft size={14} className="shrink-0" />
            <span className="truncate">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={`/advisories/${next.slug}`}
            className="inline-flex min-w-0 items-center gap-1.5 font-mono text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <span className="truncate">{next.title}</span>
            <ArrowRight size={14} className="shrink-0" />
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
