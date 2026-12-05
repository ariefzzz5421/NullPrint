import { NextResponse, type NextRequest } from "next/server";

// Note: no `runtime` segment export — the project's next.config enables
// Cache Components, which forbids it; route handlers run on the Node.js
// runtime by default.
export const maxDuration = 30;

const FETCH_TIMEOUT_MS = 6000;
const BODY_CAP_BYTES = 64 * 1024;
const DESKTOP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{1,40}$/;

type ProfileStatus = "found" | "not_found" | "unknown";

interface PlatformCheck {
  platform: string;
  template: string;
  /** Body substrings that mark a "soft 404" served with HTTP 200. */
  soft404Markers?: string[];
}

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

const PLATFORMS: PlatformCheck[] = [
  {
    platform: "Instagram",
    template: "https://www.instagram.com/{u}",
    soft404Markers: ["Sorry, this page isn't available"],
  },
  { platform: "TikTok", template: "https://www.tiktok.com/@{u}", soft404Markers: ["Couldn't find this account"] },
  { platform: "X", template: "https://x.com/{u}", soft404Markers: ["This account doesn't exist"] },
  { platform: "GitHub", template: "https://github.com/{u}" },
  { platform: "YouTube", template: "https://www.youtube.com/@{u}" },
  {
    platform: "Facebook",
    template: "https://www.facebook.com/{u}",
    soft404Markers: ["This content isn't available"],
  },
  { platform: "Reddit", template: "https://www.reddit.com/user/{u}" },
  { platform: "Telegram", template: "https://t.me/{u}" },
  { platform: "Twitch", template: "https://www.twitch.tv/{u}" },
  { platform: "Steam", template: "https://steamcommunity.com/id/{u}" },
  { platform: "Pinterest", template: "https://www.pinterest.com/{u}" },
  { platform: "Medium", template: "https://medium.com/@{u}" },
  { platform: "Dev.to", template: "https://dev.to/{u}" },
  { platform: "Keybase", template: "https://keybase.io/{u}" },
  { platform: "SoundCloud", template: "https://soundcloud.com/{u}" },
  { platform: "Vimeo", template: "https://vimeo.com/{u}" },
];


function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

/** Extract an Open Graph meta value, tolerating either attribute order. */
function ogValue(body: string, property: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${property}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = body.match(pattern);
    if (match?.[1]) return decodeEntities(match[1]);
  }
  return null;
}

function cleanTitle(raw: string | null): string | null {
  if (!raw) return null;
  const cut = raw.split(/\s+[•|]\s+/)[0]?.trim();
  return cut ? cut.slice(0, 80) : null;
}

function ogPreview(body: string): ProfilePreview | null {
  const name = cleanTitle(ogValue(body, "og:title"));
  const bioRaw = ogValue(body, "og:description");
  const bio = bioRaw ? bioRaw.slice(0, 180) : null;
  const avatarUrl = ogValue(body, "og:image");
  if (!name && !bio && !avatarUrl) return null;
  return { name, bio, avatarUrl, stats: null };
}

async function githubPreview(username: string): Promise<ProfilePreview | null> {
  try {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "User-Agent": DESKTOP_USER_AGENT, Accept: "application/vnd.github+json" },
    });
    if (!response.ok) return null;
    const data: unknown = await response.json().catch(() => null);
    if (data === null || typeof data !== "object") return null;
    const record = data as Record<string, unknown>;
    const str = (key: string) => (typeof record[key] === "string" ? (record[key] as string) : null);
    const num = (key: string) => (typeof record[key] === "number" ? (record[key] as number) : null);
    const followers = num("followers");
    const repos = num("public_repos");
    const stats =
      followers !== null && repos !== null ? `${followers} followers · ${repos} repos` : null;
    return {
      name: str("name") ?? str("login"),
      bio: str("bio"),
      avatarUrl: str("avatar_url"),
      stats,
    };
  } catch {
    return null;
  }
}

/** Read at most BODY_CAP_BYTES of a response body, then cancel the stream. */
async function readBodyCapped(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.length < BODY_CAP_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return text.slice(0, BODY_CAP_BYTES);
}

async function checkPlatform(
  check: PlatformCheck,
  username: string,
): Promise<PlatformResult> {
  const url = check.template.replace("{u}", encodeURIComponent(username));
  const base = { platform: check.platform, url };
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": DESKTOP_USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    const httpStatus = response.status;

    if (httpStatus === 404) {
      return { ...base, status: "not_found", httpStatus, preview: null };
    }

    if (httpStatus === 200) {
      const body = await readBodyCapped(response);
      if (check.soft404Markers?.some((marker) => body.includes(marker))) {
        return { ...base, status: "not_found", httpStatus, preview: null };
      }
      let preview = ogPreview(body);
      if (check.platform === "GitHub") {
        preview = (await githubPreview(username)) ?? preview;
      }
      return { ...base, status: "found", httpStatus, preview };
    }

    return { ...base, status: "unknown", httpStatus, preview: null };
  } catch {
    return { ...base, status: "unknown", httpStatus: null, preview: null };
  }
}

export async function POST(request: NextRequest) {
  let raw = "";
  try {
    const body: unknown = await request.json();
    if (
      body !== null &&
      typeof body === "object" &&
      "username" in body &&
      typeof (body as { username: unknown }).username === "string"
    ) {
      raw = (body as { username: string }).username;
    }
  } catch {
    /* malformed body — falls through to validation failure */
  }

  const username = raw.trim().replace(/^@+/, "");
  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      { error: "Invalid username. Use 1–40 characters: letters, digits, dot, underscore or hyphen." },
      { status: 400 },
    );
  }

  const settled = await Promise.allSettled(
    PLATFORMS.map((check) => checkPlatform(check, username)),
  );
  const results: PlatformResult[] = settled.map((outcome, index) =>
    outcome.status === "fulfilled"
      ? outcome.value
      : {
          platform: PLATFORMS[index].platform,
          url: PLATFORMS[index].template.replace("{u}", encodeURIComponent(username)),
          status: "unknown" as ProfileStatus,
          httpStatus: null,
          preview: null,
        },
  );

  return NextResponse.json({ username, results });
}
