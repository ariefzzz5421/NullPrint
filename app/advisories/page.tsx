"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import {
  ADVISORY_CATEGORIES,
  advisories,
  type AdvisoryCategory,
} from "@/data/advisories";
import SeverityBadge from "@/components/SeverityBadge";

type Filter = "All" | AdvisoryCategory;

const FILTERS: Filter[] = ["All", ...ADVISORY_CATEGORIES];

export default function AdvisoriesPage() {
  const [filter, setFilter] = useState<Filter>("All");

  const visible = useMemo(
    () =>
      filter === "All"
        ? advisories
        : advisories.filter((a) => a.category === filter),
    [filter],
  );

  return (
    <div className="min-w-0">
      <p className="max-w-[68ch] text-sm leading-relaxed text-muted">
        Configuration weaknesses the built-in scanner checks for, with
        detection notes and remediation steps for each.
      </p>

      {/* Category filter */}
      <div className="mt-5 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by category">
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f)}
              className={`relative cursor-pointer rounded-full px-3 py-1.5 font-mono text-xs transition-colors ${
                active ? "text-white dark:text-[#0a0b0d]" : "text-muted hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="advisory-filter-pill"
                  className="absolute inset-0 rounded-full bg-accent"
                  transition={{ type: "spring", stiffness: 350, damping: 26 }}
                />
              )}
              <span className="relative z-10">{f}</span>
            </button>
          );
        })}
      </div>

      {/* Cards */}
      <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((a) => (
          <Link key={a.slug} href={`/advisories/${a.slug}`} className="group min-w-0">
            <motion.article
              whileHover={{ y: -3 }}
              transition={{ type: "spring", stiffness: 350, damping: 26 }}
              className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <SeverityBadge severity={a.severity} />
                <span className="font-mono text-[11px] tracking-wider text-muted uppercase">
                  {a.category}
                </span>
              </div>
              <h2 className="mt-3 font-display text-base leading-snug font-bold tracking-tight text-ink">
                {a.title}
              </h2>
              <p className="mt-2 line-clamp-2 min-w-0 text-sm leading-relaxed text-muted">
                {a.summary}
              </p>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-4 font-mono text-xs font-medium text-accent">
                Read advisory
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </motion.article>
          </Link>
        ))}
      </div>

      {visible.length === 0 && (
        <p className="mt-6 font-mono text-xs text-muted">
          No advisories in this category.
        </p>
      )}
    </div>
  );
}
