"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, ExternalLink, FileSearch } from "lucide-react";
import PlatformIcon from "@/components/PlatformIcon";

interface DorkTemplate {
  platform: string;
  slug: string | null;
  /** Query pattern containing exactly one of {u} or {@u}. */
  pattern: string;
  featured?: boolean;
}

const TEMPLATES: DorkTemplate[] = [
  { platform: "Instagram", slug: "instagram", pattern: 'site:instagram.com "{@u}"', featured: true },
  { platform: "Instagram", slug: "instagram", pattern: 'site:instagram.com "{u}"' },
  { platform: "TikTok", slug: "tiktok", pattern: 'site:tiktok.com "{@u}"' },
  { platform: "X", slug: "x", pattern: 'site:x.com "{u}"' },
  { platform: "Twitter", slug: "twitter", pattern: 'site:twitter.com "{u}"' },
  { platform: "Facebook", slug: "facebook", pattern: 'site:facebook.com "{u}"' },
  { platform: "YouTube", slug: "youtube", pattern: 'site:youtube.com "{@u}"' },
  { platform: "GitHub", slug: "github", pattern: 'site:github.com "{u}"' },
  { platform: "LinkedIn", slug: "linkedin", pattern: 'site:linkedin.com/in "{u}"' },
  { platform: "Reddit", slug: "reddit", pattern: 'site:reddit.com "{u}"' },
  { platform: "Telegram", slug: "telegram", pattern: 'site:t.me "{u}"' },
  { platform: "Web mention", slug: null, pattern: '"{@u}"' },
  { platform: "Web exact", slug: null, pattern: '"{u}"' },
];

/** Trim, strip leading "@", keep only [a-zA-Z0-9._-]. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9._-]/g, "");
}

function renderPattern(pattern: string, username: string) {
  const placeholder = pattern.includes("{@u}") ? "{@u}" : "{u}";
  const [before, after] = pattern.split(placeholder);
  const shown = username || "username";
  const userPart = placeholder === "{@u}" ? `@${shown}` : shown;
  return { before, after, userPart, query: `${before}${userPart}${after}` };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function DorkCard({
  template,
  username,
  isPlaceholder,
}: {
  template: DorkTemplate;
  username: string;
  isPlaceholder: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const { before, after, userPart, query } = renderPattern(template.pattern, username);

  async function onCopy() {
    if (await copyText(query)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <article
      className={`flex h-full min-w-0 flex-col gap-3 rounded-xl border border-line bg-card p-4 ${
        template.featured ? "sm:col-span-2 lg:col-span-3 sm:p-5" : ""
      }`}
    >
      <div className="flex items-center gap-2.5">
        <PlatformIcon name={template.platform} slug={template.slug} size={template.featured ? 24 : 20} />
        <h2
          className={`min-w-0 truncate font-display font-bold tracking-tight text-ink ${
            template.featured ? "text-xl" : "text-base"
          }`}
        >
          {template.platform}
        </h2>
        {template.featured && (
          <span className="ml-auto shrink-0 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold tracking-widest text-accent uppercase">
            Featured
          </span>
        )}
      </div>

      <p
        className={`min-w-0 font-mono break-all text-muted ${
          template.featured ? "text-base sm:text-lg" : "text-sm"
        }`}
      >
        {before}
        <span className={isPlaceholder ? "text-muted/60 italic" : "font-semibold text-accent"}>
          {userPart}
        </span>
        {after}
      </p>

      <div className="mt-auto flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          {copied ? <Check size={14} className="text-accent" /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy"}
        </button>
        <a
          href={`https://www.google.com/search?q=${encodeURIComponent(query)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          <ExternalLink size={14} />
          Open
        </a>
      </div>
    </article>
  );
}

export default function DorkingWorkspace({
  initialUsername = "",
}: {
  initialUsername?: string;
}) {
  const [username, setUsername] = useState(() => normalizeUsername(initialUsername));
  const [copiedAll, setCopiedAll] = useState(false);

  const queries = useMemo(
    () => TEMPLATES.map((t) => renderPattern(t.pattern, username).query),
    [username],
  );

  async function onCopyAll() {
    if (await copyText(queries.join("\n"))) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1500);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-sm text-muted">
          <FileSearch size={16} className="shrink-0 text-accent" />
          <span>
            <span className="font-semibold text-ink tabular-nums">{TEMPLATES.length}</span>{" "}
            dorks
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCopyAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            {copiedAll ? <Check size={14} className="text-accent" /> : <Copy size={14} />}
            {copiedAll ? "Copied" : "Copy all"}
          </button>
          <Link
            href={username ? `/osint?u=${encodeURIComponent(username)}` : "/osint"}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            Check footprint
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <div>
        <label
          htmlFor="dork-username"
          className="mb-2 block font-mono text-[11px] font-semibold tracking-[0.16em] text-muted uppercase"
        >
          Username
        </label>
        <input
          id="dork-username"
          type="text"
          value={username}
          onChange={(event) => setUsername(normalizeUsername(event.target.value))}
          placeholder="@username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-14 w-full min-w-0 rounded-xl border border-line bg-card px-4 font-mono text-lg text-ink transition-shadow outline-none placeholder:text-muted/50 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)] sm:text-xl"
        />
      </div>

      <section
        aria-label="Generated dorks"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {TEMPLATES.map((template, index) => (
          <DorkCard
            key={`${template.platform}-${index}`}
            template={template}
            username={username}
            isPlaceholder={!username}
          />
        ))}
      </section>
    </div>
  );
}
