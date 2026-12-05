import { NextResponse, type NextRequest } from "next/server";

// Note: no `runtime` segment export — the project's next.config enables
// Cache Components, which forbids it; route handlers run on the Node.js
// runtime by default.
export const maxDuration = 30;

const FETCH_TIMEOUT_MS = 6000;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{1,40}$/;
const DESKTOP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const MAX_ITEMS = 8;

interface ActivityItem {
  text: string;
  timeISO: string | null;
  url: string | null;
}

interface ActivityPayload {
  platform: string;
  username: string;
  /** True when the platform exposes a public activity feed we can read. */
  supported: boolean;
  items: ActivityItem[];
  note: string | null;
}

async function fetchText(url: string, accept: string): Promise<{ ok: boolean; status: number; text: string }> {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "User-Agent": DESKTOP_USER_AGENT, Accept: accept },
  });
  const text = response.ok ? await response.text() : "";
  return { ok: response.ok, status: response.status, text: text.slice(0, 512 * 1024) };
}

async function fetchJson(url: string): Promise<{ ok: boolean; status: number; data: unknown }> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "User-Agent": DESKTOP_USER_AGENT, Accept: "application/json" },
  });
  const data: unknown = response.ok ? await response.json().catch(() => null) : null;
  return { ok: response.ok, status: response.status, data };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}
function str(record: Record<string, unknown> | null, key: string): string | null {
  const v = record?.[key];
  return typeof v === "string" ? v : null;
}
function num(record: Record<string, unknown> | null, key: string): number | null {
  const v = record?.[key];
  return typeof v === "number" ? v : null;
}
function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* ------------------------------------------------------------------ */
/* GitHub — public events API                                          */
/* ------------------------------------------------------------------ */

async function githubActivity(username: string): Promise<ActivityItem[]> {
  const { ok, data } = await fetchJson(
    `https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=20`,
  );
  if (!ok || !Array.isArray(data)) return [];
  const items: ActivityItem[] = [];
  for (const raw of data) {
    const event = asRecord(raw);
    if (!event) continue;
    const type = str(event, "type") ?? "";
    const repo = str(asRecord(event.repo), "name") ?? "";
    const payload = asRecord(event.payload);
    const repoUrl = repo ? `https://github.com/${repo}` : null;
    let text: string | null = null;
    let url: string | null = repoUrl;
    switch (type) {
      case "PushEvent": {
        const commits = Array.isArray(payload?.commits) ? payload.commits.length : 0;
        text = `Pushed ${commits} commit${commits === 1 ? "" : "s"} to ${repo}`;
        break;
      }
      case "PullRequestEvent": {
        const pr = asRecord(payload?.pull_request);
        text = `${cap(str(payload, "action") ?? "updated")} pull request #${num(pr, "number") ?? ""} in ${repo}`;
        url = str(pr, "html_url") ?? repoUrl;
        break;
      }
      case "IssuesEvent": {
        const issue = asRecord(payload?.issue);
        text = `${cap(str(payload, "action") ?? "updated")} issue #${num(issue, "number") ?? ""} in ${repo}`;
        url = str(issue, "html_url") ?? repoUrl;
        break;
      }
      case "IssueCommentEvent": {
        const issue = asRecord(payload?.issue);
        text = `Commented on #${num(issue, "number") ?? ""} in ${repo}`;
        url = str(asRecord(payload?.comment), "html_url") ?? repoUrl;
        break;
      }
      case "PullRequestReviewCommentEvent":
        text = `Reviewed code in ${repo}`;
        url = str(asRecord(payload?.comment), "html_url") ?? repoUrl;
        break;
      case "PullRequestReviewEvent":
        text = `Reviewed a pull request in ${repo}`;
        break;
      case "CreateEvent":
        text = `Created ${str(payload, "ref_type") ?? "repository"}${str(payload, "ref") ? ` ${str(payload, "ref")}` : ""} in ${repo}`;
        break;
      case "DeleteEvent":
        text = `Deleted ${str(payload, "ref_type") ?? ""} ${str(payload, "ref") ?? ""} in ${repo}`;
        break;
      case "ForkEvent":
        text = `Forked ${repo}`;
        url = str(asRecord(payload?.forkee), "html_url") ?? repoUrl;
        break;
      case "WatchEvent":
        text = `Starred ${repo}`;
        break;
      case "ReleaseEvent": {
        const release = asRecord(payload?.release);
        text = `${cap(str(payload, "action") ?? "published")} release ${str(release, "tag_name") ?? ""} in ${repo}`;
        url = str(release, "html_url") ?? repoUrl;
        break;
      }
      case "PublicEvent":
        text = `Made ${repo} public`;
        break;
      case "GollumEvent":
        text = `Edited the wiki in ${repo}`;
        break;
      default:
        text = null;
    }
    if (text) items.push({ text, timeISO: str(event, "created_at"), url });
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Dev.to — public articles API                                        */
/* ------------------------------------------------------------------ */

async function devtoActivity(username: string): Promise<ActivityItem[]> {
  const { ok, data } = await fetchJson(
    `https://dev.to/api/articles?username=${encodeURIComponent(username)}&per_page=${MAX_ITEMS}`,
  );
  if (!ok || !Array.isArray(data)) return [];
  return data.slice(0, MAX_ITEMS).map((raw) => {
    const article = asRecord(raw);
    const reactions = num(article, "positive_reactions_count");
    return {
      text: `Published “${str(article, "title") ?? "an article"}”${reactions !== null ? ` · ${reactions} reactions` : ""}`,
      timeISO: str(article, "published_at"),
      url: str(article, "url"),
    };
  });
}

/* ------------------------------------------------------------------ */
/* RSS helpers (Medium, YouTube)                                       */
/* ------------------------------------------------------------------ */

function rssItems(xml: string, atom: boolean): ActivityItem[] {
  const items: ActivityItem[] = [];
  const blocks = atom
    ? xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? []
    : xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const pick = (block: string, tag: string): string | null => {
    const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
    if (!match?.[1]) return null;
    return match[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").trim() || null;
  };
  for (const block of blocks.slice(0, MAX_ITEMS)) {
    const title = pick(block, "title");
    if (!title) continue;
    let link = pick(block, "link");
    if (atom && !link) {
      const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      link = hrefMatch?.[1] ?? null;
    }
    const dateRaw = pick(block, atom ? "published" : "pubDate") ?? pick(block, "updated");
    const timeISO = dateRaw ? new Date(dateRaw).toISOString() : null;
    items.push({ text: title, timeISO, url: link });
  }
  return items;
}

async function mediumActivity(username: string): Promise<ActivityItem[]> {
  const { ok, text } = await fetchText(`https://medium.com/feed/@${encodeURIComponent(username)}`, "application/rss+xml");
  if (!ok) return [];
  return rssItems(text, false).map((item) => ({ ...item, text: `Published “${item.text}”` }));
}

async function youtubeActivity(username: string): Promise<{ items: ActivityItem[]; note: string | null }> {
  const page = await fetchText(`https://www.youtube.com/@${encodeURIComponent(username)}`, "text/html");
  if (!page.ok) return { items: [], note: "YouTube did not return the channel page." };
  const idMatch = page.text.match(/"channelId":"(UC[\w-]{10,})"/) ?? page.text.match(/"externalId":"(UC[\w-]{10,})"/);
  const channelId = idMatch?.[1];
  if (!channelId) return { items: [], note: "Could not resolve the channel id." };
  const feed = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, "application/rss+xml");
  if (!feed.ok) return { items: [], note: "YouTube feed unavailable." };
  return {
    items: rssItems(feed.text, true).map((item) => ({ ...item, text: `Uploaded “${item.text}”` })),
    note: null,
  };
}

/* ------------------------------------------------------------------ */
/* Reddit — public overview JSON (often blocked from cloud IPs)        */
/* ------------------------------------------------------------------ */

async function redditActivity(username: string): Promise<{ items: ActivityItem[]; note: string | null }> {
  const { ok, status, data } = await fetchJson(
    `https://www.reddit.com/user/${encodeURIComponent(username)}/overview.json?limit=15&raw_json=1`,
  );
  if (!ok) return { items: [], note: `Reddit refused the request (HTTP ${status}).` };
  const children = asRecord(data)?.data as Record<string, unknown> | undefined;
  const list = Array.isArray(children?.children) ? children.children : [];
  const items: ActivityItem[] = [];
  for (const raw of list) {
    const child = asRecord(raw);
    const entry = asRecord(child?.data);
    if (!entry) continue;
    const sub = str(entry, "subreddit") ?? "";
    const created = num(entry, "created_utc");
    const timeISO = created ? new Date(created * 1000).toISOString() : null;
    const permalink = str(entry, "permalink");
    const url = permalink ? `https://www.reddit.com${permalink}` : null;
    if (child?.kind === "t1") {
      const body = (str(entry, "body") ?? "").replace(/\s+/g, " ").slice(0, 90);
      items.push({ text: `Commented in r/${sub}: “${body}…”`, timeISO, url });
    } else if (child?.kind === "t3") {
      items.push({ text: `Posted in r/${sub}: “${str(entry, "title") ?? ""}”`, timeISO, url });
    }
    if (items.length >= MAX_ITEMS) break;
  }
  return { items, note: items.length ? null : "No public posts or comments returned." };
}

/* ------------------------------------------------------------------ */

const FEED_PLATFORMS = new Set(["GitHub", "Dev.to", "Medium", "YouTube", "Reddit"]);

export async function POST(request: NextRequest) {
  let platform = "";
  let rawUsername = "";
  try {
    const body: unknown = await request.json();
    const record = asRecord(body);
    platform = str(record, "platform") ?? "";
    rawUsername = str(record, "username") ?? "";
  } catch {
    /* malformed body — validation below fails */
  }

  const username = rawUsername.trim().replace(/^@+/, "");
  if (!USERNAME_PATTERN.test(username) || !platform) {
    return NextResponse.json({ error: "Invalid platform or username." }, { status: 400 });
  }

  const payload: ActivityPayload = {
    platform,
    username,
    supported: FEED_PLATFORMS.has(platform),
    items: [],
    note: null,
  };
  if (!payload.supported) return NextResponse.json(payload);

  try {
    if (platform === "GitHub") {
      payload.items = await githubActivity(username);
      if (!payload.items.length) payload.note = "No public events returned (quiet account or API rate limit).";
    } else if (platform === "Dev.to") {
      payload.items = await devtoActivity(username);
      if (!payload.items.length) payload.note = "No articles returned.";
    } else if (platform === "Medium") {
      payload.items = await mediumActivity(username);
      if (!payload.items.length) payload.note = "No stories returned from the feed.";
    } else if (platform === "YouTube") {
      const result = await youtubeActivity(username);
      payload.items = result.items;
      payload.note = result.note;
    } else if (platform === "Reddit") {
      const result = await redditActivity(username);
      payload.items = result.items;
      payload.note = result.note;
    }
  } catch {
    payload.note = "Activity lookup failed — try again.";
  }

  return NextResponse.json(payload);
}
