"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  Radar,
} from "lucide-react";
import PlatformIcon from "@/components/PlatformIcon";
import { normalizeUsername } from "@/components/DorkingWorkspace";

type ProfileStatus = "found" | "not_found" | "unknown";

interface ProfilePreview {
  name: string | null;
  bio: string | null;
  avatarUrl: string | null;
  stats: string | null;
}

interface PlatformResult {
  platform: string;
  url: string;
  status: ProfileStatus;
  httpStatus: number | null;
  preview: ProfilePreview | null;
}

const STATUS_RANK: Record<ProfileStatus, number> = {
  found: 0,
  unknown: 1,
  not_found: 2,
};

function sortResults(list: PlatformResult[]): PlatformResult[] {
  return [...list].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]);
}

function Avatar({ src, platform }: { src: string; platform: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`${platform} profile picture`}
      width={44}
      height={44}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-line"
    />
  );
}

const PLATFORM_SLUGS: Record<string, string> = {
  Instagram: "instagram",
  TikTok: "tiktok",
  X: "x",
  GitHub: "github",
  YouTube: "youtube",
  Facebook: "facebook",
  Reddit: "reddit",
  Telegram: "telegram",
  Twitch: "twitch",
  Steam: "steam",
  Pinterest: "pinterest",
  Medium: "medium",
  "Dev.to": "devdotto",
  Keybase: "keybase",
  SoundCloud: "soundcloud",
  Vimeo: "vimeo",
};

const STATUS_LABEL: Record<ProfileStatus, string> = {
  found: "Found",
  not_found: "Not found",
  unknown: "Unknown",
};

const STATUS_CHIP: Record<ProfileStatus, string> = {
  found: "bg-accent-soft text-positive ring-1 ring-accent/40",
  not_found: "text-muted ring-1 ring-line",
  unknown: "text-warning ring-1 ring-warning/40",
};

interface ActivityItem {
  text: string;
  timeISO: string | null;
  url: string | null;
}

interface ActivityData {
  supported: boolean;
  items: ActivityItem[];
  note: string | null;
}

const FEED_PLATFORMS = new Set(["GitHub", "Dev.to", "Medium", "YouTube", "Reddit"]);

/** Deep link to the platform's own activity surface (for platforms with no public feed). */
function activityUrl(result: PlatformResult): string {
  switch (result.platform) {
    case "X":
      return `${result.url}/with_replies`;
    case "Twitch":
      return `${result.url}/videos`;
    case "SoundCloud":
      return `${result.url}/tracks`;
    case "Vimeo":
      return `${result.url}/videos`;
    default:
      return result.url;
  }
}

function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 90) return "just now";
  const minutes = seconds / 60;
  if (minutes < 90) return `${Math.round(minutes)}m ago`;
  const hours = minutes / 60;
  if (hours < 36) return `${Math.round(hours)}h ago`;
  const days = hours / 24;
  if (days < 45) return `${Math.round(days)}d ago`;
  const months = days / 30;
  if (months < 18) return `${Math.round(months)}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

const WIB_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const PLATFORM_COUNT = 16;

export default function OsintWorkspace({
  initialUsername = "",
}: {
  initialUsername?: string;
}) {
  const [username, setUsername] = useState(() => normalizeUsername(initialUsername));
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlatformResult[] | null>(null);
  const [scannedFor, setScannedFor] = useState("");
  const [copied, setCopied] = useState(false);
  const [activity, setActivity] = useState<
    Record<string, { loading: boolean; open: boolean; data: ActivityData | null }>
  >({});

  const counts = results
    ? {
        found: results.filter((r) => r.status === "found").length,
        notFound: results.filter((r) => r.status === "not_found").length,
        unknown: results.filter((r) => r.status === "unknown").length,
      }
    : null;

  async function onScan(event: FormEvent) {
    event.preventDefault();
    if (!username || scanning) return;
    setScanning(true);
    setError(null);
    try {
      const response = await fetch("/api/osint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          data !== null &&
          typeof data === "object" &&
          "error" in data &&
          typeof (data as { error: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Scan failed — try again.";
        throw new Error(message);
      }
      const payload = data as { username: string; results: PlatformResult[] };
      setResults(payload.results);
      setActivity({});
      setScannedFor(payload.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed — try again.");
      setResults(null);
    } finally {
      setScanning(false);
    }
  }

  async function toggleActivity(result: PlatformResult) {
    const key = result.platform;
    const existing = activity[key];
    if (existing?.data) {
      setActivity((prev) => ({ ...prev, [key]: { ...existing, open: !existing.open } }));
      return;
    }
    setActivity((prev) => ({ ...prev, [key]: { loading: true, open: true, data: null } }));
    try {
      const response = await fetch("/api/osint/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: result.platform, username: scannedFor }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok || data === null || typeof data !== "object") throw new Error("failed");
      setActivity((prev) => ({
        ...prev,
        [key]: { loading: false, open: true, data: data as ActivityData },
      }));
    } catch {
      setActivity((prev) => ({
        ...prev,
        [key]: {
          loading: false,
          open: true,
          data: { supported: true, items: [], note: "Activity lookup failed — try again." },
        },
      }));
    }
  }

  async function onCopyResults() {
    if (!results) return;
    const text = sortResults(results)
      .map((r) => `${r.platform} — ${STATUS_LABEL[r.status]} — ${r.url}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-sm text-muted">
          <Radar size={16} className="shrink-0 text-accent" />
          <span>
            <span className="font-semibold text-ink tabular-nums">{PLATFORM_COUNT}</span>{" "}
            platforms
          </span>
        </div>
        <Link
          href={username ? `/dorking?u=${encodeURIComponent(username)}` : "/dorking"}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          Open in Dorking
          <ArrowRight size={14} />
        </Link>
      </div>

      <form onSubmit={onScan} className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="osint-username" className="sr-only">
            Username
          </label>
          <input
            id="osint-username"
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
        <button
          type="submit"
          disabled={!username || scanning}
          className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-6 font-display text-base font-bold tracking-tight text-[#06231a] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {scanning ? (
            <Loader2 size={18} className="shrink-0 animate-spin" />
          ) : (
            <Radar size={18} className="shrink-0" />
          )}
          {scanning ? "Scanning…" : "Scan"}
        </button>
      </form>

      {scanning && (
        <p className="flex items-center gap-2 font-mono text-sm text-muted" role="status">
          <Loader2 size={15} className="shrink-0 animate-spin text-accent" />
          Checking {PLATFORM_COUNT} platforms…
        </p>
      )}

      {error && !scanning && (
        <p className="rounded-xl border border-negative/40 bg-card px-4 py-3 text-sm text-negative" role="alert">
          {error}
        </p>
      )}

      {results && counts && !scanning && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3">
            <p className="min-w-0 font-mono text-sm text-muted">
              <span className="font-semibold text-ink">@{scannedFor}</span>
              {" — "}
              <span className="text-positive tabular-nums">{counts.found} found</span>
              {" · "}
              <span className="tabular-nums">{counts.notFound} not found</span>
              {" · "}
              <span className="text-warning tabular-nums">{counts.unknown} unknown</span>
            </p>
            <button
              type="button"
              onClick={onCopyResults}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              {copied ? <Check size={14} className="text-accent" /> : <Copy size={14} />}
              {copied ? "Copied" : "Copy results"}
            </button>
          </div>
          <p className="-mt-3 text-xs text-muted">
            Status is heuristic — some platforms hide or fake missing profiles.
          </p>

          <section
            aria-label="Platform results"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {sortResults(results).map((result) => {
              const openable = result.status !== "not_found";
              return (
                <article
                  key={result.platform}
                  className="flex h-full min-w-0 flex-col gap-3 rounded-xl border border-line bg-card p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <PlatformIcon
                      name={result.platform}
                      slug={PLATFORM_SLUGS[result.platform] ?? null}
                      size={20}
                    />
                    <h2 className="min-w-0 truncate font-display text-base font-bold tracking-tight text-ink">
                      {result.platform}
                    </h2>
                    <span
                      className={`ml-auto shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tracking-widest uppercase ${STATUS_CHIP[result.status]}`}
                    >
                      {STATUS_LABEL[result.status]}
                    </span>
                  </div>
                  {result.preview && (
                    <div className="flex min-w-0 items-start gap-3">
                      {result.preview.avatarUrl && (
                        <Avatar src={result.preview.avatarUrl} platform={result.platform} />
                      )}
                      <div className="flex min-w-0 flex-col gap-0.5">
                        {result.preview.name && (
                          <p className="truncate text-sm font-semibold text-ink">
                            {result.preview.name}
                          </p>
                        )}
                        {result.preview.bio && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                            {result.preview.bio}
                          </p>
                        )}
                        {result.preview.stats && (
                          <p className="font-mono text-[11px] text-muted">
                            {result.preview.stats}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  <p className="min-w-0 font-mono text-xs break-all text-muted">
                    {result.url}
                  </p>
                  <div className="mt-auto pt-1">
                    {openable ? (
                      <a
                        href={result.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-muted transition-colors hover:text-ink"
                      >
                        <ExternalLink size={14} />
                        Open
                      </a>
                    ) : (
                      <span className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-muted/50">
                        <ExternalLink size={14} />
                        Open
                      </span>
                    )}
                  </div>
                  {result.status === "found" && (
                    <div className="border-t border-line pt-3">
                      {FEED_PLATFORMS.has(result.platform) ? (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleActivity(result)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
                            aria-expanded={activity[result.platform]?.open ?? false}
                          >
                            <Activity size={14} className="text-accent" />
                            Latest activity
                            <ChevronDown
                              size={14}
                              className={`transition-transform ${activity[result.platform]?.open ? "rotate-180" : ""}`}
                            />
                          </button>
                          {activity[result.platform]?.loading && (
                            <p className="mt-2 flex items-center gap-2 font-mono text-xs text-muted" role="status">
                              <Loader2 size={12} className="animate-spin text-accent" />
                              Loading activity…
                            </p>
                          )}
                          {activity[result.platform]?.open && activity[result.platform]?.data && (
                            <div className="mt-2.5">
                              {activity[result.platform]!.data!.items.length > 0 ? (
                                <ul className="flex flex-col gap-2.5">
                                  {activity[result.platform]!.data!.items.map((item, index) => (
                                    <li key={index} className="min-w-0">
                                      {item.url ? (
                                        <a
                                          href={item.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="block truncate text-xs text-ink/90 hover:text-accent hover:underline hover:underline-offset-2"
                                          title={item.text}
                                        >
                                          {item.text}
                                        </a>
                                      ) : (
                                        <p className="truncate text-xs text-ink/90" title={item.text}>
                                          {item.text}
                                        </p>
                                      )}
                                      {item.timeISO && (
                                        <p className="mt-0.5 font-mono text-[10px] text-muted">
                                          {timeAgo(item.timeISO)} · {WIB_FORMAT.format(new Date(item.timeISO))} WIB
                                        </p>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-muted">
                                  {activity[result.platform]!.data!.note ?? "No recent public activity."}
                                </p>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <a
                          href={activityUrl(result)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
                        >
                          <Activity size={14} className="text-accent" />
                          Activity on {result.platform}
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
