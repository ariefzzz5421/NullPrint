import { NextResponse, type NextRequest } from "next/server";
import { lookup, resolve4, resolve6, resolveCname, resolveMx, resolveNs, resolveTxt } from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";
import type {
  CrawlResult,
  CrawlSiteKind,
  CrawlTechCategory,
  CrawlTechItem,
  DnsResult,
  HeaderAudit,
  HeadersResult,
  PathProbe,
  ReconResult,
  SslResult,
  TechItem,
} from "@/lib/types";

// Note: no `runtime` segment export — the project's next.config enables
// Cache Components, which forbids it; route handlers run on the Node.js
// runtime by default, so node:dns / node:tls remain available.
export const maxDuration = 30;

const ALLOWLIST = ["recon", "headers", "dns", "ssl", "check"] as const;
type Command = (typeof ALLOWLIST)[number];

const FETCH_TIMEOUT_MS = 8000;
const BODY_CAP_BYTES = 64 * 1024;
const MAX_REDIRECTS = 3;
const USER_AGENT = "NullPrint-Scanner/1.0 (+https://nullprint.local)";

const CRAWL_BODY_CAP_BYTES = 256 * 1024;
const CRAWL_PAGE_CAP_BYTES = 32 * 1024;
const CRAWL_PAGE_TIMEOUT_MS = 5000;
const CRAWL_MAX_PAGES = 8;

/* ------------------------------------------------------------------ */
/* Domain validation + SSRF guard                                      */
/* ------------------------------------------------------------------ */

function normalizeDomain(raw: string): string | null {
  let d = raw.trim().toLowerCase();
  d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  d = d.split("/")[0].split("?")[0].split("#")[0];
  d = d.split(":")[0];
  d = d.replace(/\.$/, "");
  if (!d || d.length > 253) return null;
  if (d === "localhost") return null;
  if (/\.(local|internal|lan|home|corp|intranet)$/.test(d)) return null;
  if (net.isIPv4(d)) return d;
  const hostnameRe =
    /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
  if (!hostnameRe.test(d)) return null;
  return d;
}

function isPublicIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  const [a, b, c] = parts;
  if (a === 10) return false; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return false; // 172.16.0.0/12
  if (a === 192 && b === 168) return false; // 192.168.0.0/16
  if (a === 127) return false; // loopback
  if (a === 169 && b === 254) return false; // link-local / metadata
  if (a === 0) return false; // 0.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT 100.64.0.0/10
  if (a === 192 && b === 0 && c === 0) return false; // 192.0.0.0/24
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking 198.18.0.0/15
  if (a >= 224) return false; // multicast 224/4 + reserved 240/4
  return true;
}

function isPublicIP(ip: string): boolean {
  if (net.isIPv4(ip)) return isPublicIPv4(ip);
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return false;
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice("::ffff:".length);
    if (net.isIPv4(v4)) return isPublicIPv4(v4);
    return false;
  }
  if (/^fe[89ab]/.test(lower)) return false; // fe80::/10 link-local
  if (/^f[cd]/.test(lower)) return false; // fc00::/7 unique-local
  return true;
}

type GuardResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

async function assertPublicHost(host: string): Promise<GuardResult> {
  if (net.isIP(host)) {
    return isPublicIP(host)
      ? { ok: true }
      : {
          ok: false,
          status: 403,
          error: "Target resolves to a non-public address — blocked",
        };
  }
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    return { ok: false, status: 502, error: "Could not resolve target host" };
  }
  if (!addresses.length) {
    return { ok: false, status: 502, error: "Could not resolve target host" };
  }
  if (addresses.some((a) => !isPublicIP(a.address))) {
    return {
      ok: false,
      status: 403,
      error: "Target resolves to a non-public address — blocked",
    };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Guarded fetch: manual redirects, each hop re-validated              */
/* ------------------------------------------------------------------ */

interface FetchOutcome {
  status: number;
  headers: Headers;
  url: string;
  redirected: boolean;
  bodyText: string | null;
}

async function readBodyCapped(
  res: Response,
  capBytes: number = BODY_CAP_BYTES,
): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < capBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* stream already closed */
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)))
    .subarray(0, capBytes)
    .toString("utf8");
}

interface SafeFetchOptions {
  capBytes?: number;
  timeoutMs?: number;
}

async function safeFetch(
  initialUrl: string,
  readBody: boolean,
  opts: SafeFetchOptions = {},
): Promise<FetchOutcome> {
  const capBytes = opts.capBytes ?? BODY_CAP_BYTES;
  const timeoutMs = opts.timeoutMs ?? FETCH_TIMEOUT_MS;
  let current = new URL(initialUrl);
  let redirected = false;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.protocol !== "https:" && current.protocol !== "http:") {
      throw new Error("Unsupported protocol");
    }
    const guard = await assertPublicHost(current.hostname);
    if (!guard.ok) {
      const err = new Error(guard.error) as Error & { status?: number };
      err.status = guard.status;
      throw err;
    }
    const res = await fetch(current.toString(), {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": USER_AGENT, accept: "*/*" },
    });
    const isRedirect = res.status >= 300 && res.status < 400;
    const location = res.headers.get("location");
    if (isRedirect && location && hop < MAX_REDIRECTS) {
      redirected = true;
      current = new URL(location, current);
      continue;
    }
    const bodyText = readBody ? await readBodyCapped(res, capBytes) : null;
    return {
      status: res.status,
      headers: res.headers,
      url: current.toString(),
      redirected,
      bodyText,
    };
  }
  throw new Error("Too many redirects");
}

async function fetchSite(
  domain: string,
  path: string,
  readBody: boolean,
): Promise<FetchOutcome> {
  try {
    return await safeFetch(`https://${domain}${path}`, readBody);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 403) throw err; // SSRF block — never fall back
    return await safeFetch(`http://${domain}${path}`, readBody);
  }
}

/* ------------------------------------------------------------------ */
/* recon                                                               */
/* ------------------------------------------------------------------ */

function detectTech(
  headers: Headers,
  html: string,
  cookieNames: string[],
): { tech: TechItem[]; cdn: string | null } {
  const found = new Map<string, TechItem>();
  const add = (slug: string, name: string, role: string) => {
    if (!found.has(slug)) found.set(slug, { slug, name, role });
  };

  const server = (headers.get("server") ?? "").toLowerCase();
  const poweredBy = (headers.get("x-powered-by") ?? "").toLowerCase();
  let cdn: string | null = null;

  if (server.includes("cloudflare") || headers.get("cf-ray")) {
    add("cloudflare", "Cloudflare", "CDN / WAF");
    cdn = "Cloudflare";
  }
  if (headers.get("x-vercel-id") || server.includes("vercel")) {
    add("vercel", "Vercel", "Hosting / CDN");
    if (!cdn) cdn = "Vercel";
  }
  if (
    headers.get("x-amz-request-id") ||
    headers.get("x-amz-id-2") ||
    server.includes("amazons3") ||
    server.includes("awselb")
  ) {
    add("amazonaws", "AWS", "Cloud");
  }
  if (server.includes("nginx")) add("nginx", "Nginx", "Web server");
  if (server.includes("apache")) add("apache", "Apache", "Web server");

  const body = html.toLowerCase();
  const generator =
    html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    "";

  if (
    poweredBy.includes("next.js") ||
    body.includes("/_next/") ||
    headers.get("x-powered-by")?.includes("Next.js")
  ) {
    add("nextdotjs", "Next.js", "Framework");
    add("react", "React", "Library");
  }
  if (
    body.includes("wp-content") ||
    body.includes("wp-includes") ||
    generator.toLowerCase().includes("wordpress")
  ) {
    add("wordpress", "WordPress", "CMS");
  }
  if (
    cookieNames.some((n) => n.toLowerCase().includes("laravel") || n === "XSRF-TOKEN") ||
    body.includes("laravel")
  ) {
    add("laravel", "Laravel", "Framework");
  }
  if (body.includes("data-reactroot") || body.includes("react-dom")) {
    add("react", "React", "Library");
  }

  return { tech: [...found.values()], cdn };
}

async function runRecon(domain: string): Promise<ReconResult> {
  let main: FetchOutcome;
  try {
    main = await fetchSite(domain, "/", true);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 403) throw err;
    const wrapped = new Error("Target unreachable") as Error & { status?: number };
    wrapped.status = 502;
    throw wrapped;
  }

  const cookieNames: string[] = [];
  try {
    for (const raw of main.headers.getSetCookie()) {
      const name = raw.split("=")[0]?.trim();
      if (name) cookieNames.push(name);
    }
  } catch {
    /* getSetCookie unavailable — ignore */
  }

  const { tech, cdn } = detectTech(main.headers, main.bodyText ?? "", cookieNames);

  const probePaths = [
    "/robots.txt",
    "/sitemap.xml",
    "/.well-known/security.txt",
    "/favicon.ico",
    "/.env",
    "/.git/HEAD",
  ] as const;

  let robots = { exists: false, disallowCount: 0 };
  const paths: PathProbe[] = await Promise.all(
    probePaths.map(async (path): Promise<PathProbe> => {
      try {
        const readBody = path === "/robots.txt";
        const outcome = await fetchSite(domain, path, readBody);
        if (path === "/robots.txt" && outcome.status === 200) {
          const disallowCount = (outcome.bodyText ?? "")
            .split("\n")
            .filter((line) => /^\s*disallow\s*:/i.test(line)).length;
          robots = { exists: true, disallowCount };
        }
        const exposed =
          (path === "/.env" || path === "/.git/HEAD") && outcome.status === 200;
        return {
          path,
          status: outcome.status,
          ...(exposed ? { exposed: true, note: "Sensitive file reachable" } : {}),
        };
      } catch {
        return { path, status: null, note: "Probe failed" };
      }
    }),
  );

  return {
    command: "recon",
    domain,
    url: main.url,
    status: main.status,
    redirected: main.redirected,
    server: main.headers.get("server"),
    poweredBy: main.headers.get("x-powered-by"),
    contentType: main.headers.get("content-type"),
    cookies: cookieNames,
    cdn,
    tech,
    paths,
    robots,
  };
}

/* ------------------------------------------------------------------ */
/* headers                                                             */
/* ------------------------------------------------------------------ */

function gradeFor(score: number): string {
  if (score >= 95) return "A+";
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

function auditHeaders(headers: Headers): HeaderAudit[] {
  const get = (name: string) => headers.get(name);
  const truncate = (v: string | null) =>
    v === null ? null : v.length > 200 ? `${v.slice(0, 200)}…` : v;

  // Content-Security-Policy — 25
  const csp = get("content-security-policy");
  let cspAudit: HeaderAudit;
  if (!csp) {
    cspAudit = {
      name: "Content-Security-Policy",
      present: false,
      value: null,
      points: 0,
      maxPoints: 25,
      status: "missing",
    };
  } else {
    const directives = new Map<string, string>();
    for (const part of csp.split(";")) {
      const [key, ...rest] = part.trim().split(/\s+/);
      if (key) directives.set(key.toLowerCase(), rest.join(" "));
    }
    const scriptSrc =
      directives.get("script-src") ?? directives.get("default-src") ?? "";
    const unsafe =
      scriptSrc.includes("'unsafe-inline'") ||
      scriptSrc.includes("'unsafe-eval'") ||
      scriptSrc.split(/\s+/).includes("*");
    cspAudit = {
      name: "Content-Security-Policy",
      present: true,
      value: truncate(csp),
      points: unsafe ? 15 : 25,
      maxPoints: 25,
      status: unsafe ? "warn" : "ok",
      ...(unsafe
        ? { note: "script-src allows unsafe-inline / unsafe-eval / wildcard" }
        : {}),
    };
  }

  // Strict-Transport-Security — 20
  const hsts = get("strict-transport-security");
  let hstsAudit: HeaderAudit;
  if (!hsts) {
    hstsAudit = {
      name: "Strict-Transport-Security",
      present: false,
      value: null,
      points: 0,
      maxPoints: 20,
      status: "missing",
    };
  } else {
    const maxAge = Number(hsts.match(/max-age\s*=\s*(\d+)/i)?.[1] ?? 0);
    const strong = maxAge >= 31536000;
    hstsAudit = {
      name: "Strict-Transport-Security",
      present: true,
      value: truncate(hsts),
      points: strong ? 20 : 10,
      maxPoints: 20,
      status: strong ? "ok" : "warn",
      ...(strong ? {} : { note: `max-age ${maxAge} is below 31536000` }),
    };
  }

  // X-Frame-Options — 15 (CSP frame-ancestors counts)
  const xfo = get("x-frame-options");
  const hasFrameAncestors = (csp ?? "")
    .toLowerCase()
    .includes("frame-ancestors");
  let xfoAudit: HeaderAudit;
  if (xfo) {
    const v = xfo.trim().toUpperCase();
    const good = v === "DENY" || v === "SAMEORIGIN";
    xfoAudit = {
      name: "X-Frame-Options",
      present: true,
      value: truncate(xfo),
      points: good ? 15 : 7,
      maxPoints: 15,
      status: good ? "ok" : "warn",
      ...(good ? {} : { note: `Unexpected value "${xfo.trim()}"` }),
    };
  } else if (hasFrameAncestors) {
    xfoAudit = {
      name: "X-Frame-Options",
      present: true,
      value: "Covered by CSP frame-ancestors",
      points: 15,
      maxPoints: 15,
      status: "ok",
    };
  } else {
    xfoAudit = {
      name: "X-Frame-Options",
      present: false,
      value: null,
      points: 0,
      maxPoints: 15,
      status: "missing",
    };
  }

  // X-Content-Type-Options — 15
  const xcto = get("x-content-type-options");
  const xctoAudit: HeaderAudit = !xcto
    ? {
        name: "X-Content-Type-Options",
        present: false,
        value: null,
        points: 0,
        maxPoints: 15,
        status: "missing",
      }
    : xcto.trim().toLowerCase() === "nosniff"
      ? {
          name: "X-Content-Type-Options",
          present: true,
          value: truncate(xcto),
          points: 15,
          maxPoints: 15,
          status: "ok",
        }
      : {
          name: "X-Content-Type-Options",
          present: true,
          value: truncate(xcto),
          points: 5,
          maxPoints: 15,
          status: "warn",
          note: 'Expected "nosniff"',
        };

  // Referrer-Policy — 10
  const rp = get("referrer-policy");
  const safeRp = [
    "no-referrer",
    "same-origin",
    "strict-origin",
    "strict-origin-when-cross-origin",
    "origin",
    "origin-when-cross-origin",
  ];
  const rpAudit: HeaderAudit = !rp
    ? {
        name: "Referrer-Policy",
        present: false,
        value: null,
        points: 0,
        maxPoints: 10,
        status: "missing",
      }
    : safeRp.includes(rp.trim().toLowerCase())
      ? {
          name: "Referrer-Policy",
          present: true,
          value: truncate(rp),
          points: 10,
          maxPoints: 10,
          status: "ok",
        }
      : {
          name: "Referrer-Policy",
          present: true,
          value: truncate(rp),
          points: 4,
          maxPoints: 10,
          status: "warn",
          note: `Weak value "${rp.trim()}"`,
        };

  // Permissions-Policy — 15
  const pp = get("permissions-policy");
  const ppAudit: HeaderAudit = pp
    ? {
        name: "Permissions-Policy",
        present: true,
        value: truncate(pp),
        points: 15,
        maxPoints: 15,
        status: "ok",
      }
    : {
        name: "Permissions-Policy",
        present: false,
        value: null,
        points: 0,
        maxPoints: 15,
        status: "missing",
      };

  return [cspAudit, hstsAudit, xfoAudit, xctoAudit, rpAudit, ppAudit];
}

async function runHeaders(domain: string): Promise<HeadersResult> {
  let outcome: FetchOutcome;
  try {
    outcome = await fetchSite(domain, "/", false);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 403) throw err;
    const wrapped = new Error("Target unreachable") as Error & { status?: number };
    wrapped.status = 502;
    throw wrapped;
  }
  const audits = auditHeaders(outcome.headers);
  const score = audits.reduce((sum, h) => sum + h.points, 0);
  return {
    command: "headers",
    domain,
    url: outcome.url,
    status: outcome.status,
    score,
    grade: gradeFor(score),
    headers: audits,
  };
}

/* ------------------------------------------------------------------ */
/* dns                                                                 */
/* ------------------------------------------------------------------ */

async function runDns(domain: string): Promise<DnsResult> {
  const settle = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };
  const [A, AAAA, MX, NS, TXT, CNAME] = await Promise.all([
    settle(() => resolve4(domain), [] as string[]),
    settle(() => resolve6(domain), [] as string[]),
    settle(() => resolveMx(domain), [] as { exchange: string; priority: number }[]),
    settle(() => resolveNs(domain), [] as string[]),
    settle(() => resolveTxt(domain), [] as string[][]),
    settle(() => resolveCname(domain), [] as string[]),
  ]);
  return {
    command: "dns",
    domain,
    A,
    AAAA,
    MX: [...MX].sort((x, y) => x.priority - y.priority),
    NS,
    TXT: TXT.map((chunks) => chunks.join("")),
    CNAME,
  };
}

/* ------------------------------------------------------------------ */
/* ssl                                                                 */
/* ------------------------------------------------------------------ */

function runSsl(domain: string): Promise<SslResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const socket = tls.connect(
      {
        host: domain,
        port: 443,
        servername: net.isIP(domain) ? undefined : domain,
        rejectUnauthorized: false,
        timeout: FETCH_TIMEOUT_MS,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol();
          const authorized = socket.authorized;
          socket.end();
          if (!cert || !cert.valid_to) {
            rejectPromise(new Error("No certificate presented"));
            return;
          }
          const validTo = new Date(cert.valid_to);
          const validFrom = new Date(cert.valid_from);
          const daysRemaining = Math.floor(
            (validTo.getTime() - Date.now()) / 86_400_000,
          );
          const certField = (
            v: string | string[] | undefined,
          ): string | undefined => (Array.isArray(v) ? v[0] : v);
          const subject =
            certField(cert.subject?.CN) ?? certField(cert.subject?.O) ?? domain;
          const issuer =
            certField(cert.issuer?.O) ?? certField(cert.issuer?.CN) ?? "Unknown";
          resolvePromise({
            command: "ssl",
            domain,
            subject,
            issuer,
            validFrom: validFrom.toISOString(),
            validTo: validTo.toISOString(),
            daysRemaining,
            protocol,
            authorized,
            fingerprint256: (cert.fingerprint256 ?? "").slice(0, 47),
          });
        } catch (err) {
          rejectPromise(err instanceof Error ? err : new Error("TLS check failed"));
        }
      },
    );
    socket.on("timeout", () => {
      socket.destroy(new Error("TLS handshake timed out"));
    });
    socket.on("error", (err) => {
      rejectPromise(err);
    });
  });
}

/* ------------------------------------------------------------------ */
/* check (site crawl)                                                  */
/* ------------------------------------------------------------------ */

function parseCheckTarget(raw: string): { url: URL; host: string } | null {
  let t = raw.trim();
  if (!t) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `https://${t}`;
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.username = "";
  url.password = "";
  url.hash = "";
  const host = normalizeDomain(url.hostname);
  if (!host) return null;
  return { url, host };
}

async function fetchCheckTarget(
  url: URL,
  opts: SafeFetchOptions,
): Promise<FetchOutcome> {
  try {
    return await safeFetch(url.toString(), true, opts);
  } catch (err) {
    if ((err as { status?: number }).status === 403) throw err; // SSRF block
    if (url.protocol === "https:") {
      const httpUrl = new URL(url.toString());
      httpUrl.protocol = "http:";
      return await safeFetch(httpUrl.toString(), true, opts);
    }
    throw err;
  }
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n: string) =>
      String.fromCodePoint(Number(n)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) =>
      String.fromCodePoint(parseInt(h, 16)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&[lr]squo;/g, "'")
    .replace(/&[lr]dquo;/g, '"')
    .replace(/&hellip;/g, "…")
    .replace(/&copy;/g, "©")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTitle(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return null;
  const title = decodeEntities(m[1].replace(/<[^>]+>/g, ""));
  return title ? title.slice(0, 200) : null;
}

function metaContent(html: string, key: "description" | "generator"): string | null {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:name|property)=["']${key}["'][^>]*?content=["']([^"']*)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*?(?:name|property)=["']${key}["']`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) {
      const value = decodeEntities(m[1]);
      return value ? value : null;
    }
  }
  return null;
}

function linkTagHref(html: string, relIncludes: string): string | null {
  const tags = html.match(/<link[^>]+>/gi) ?? [];
  for (const tag of tags) {
    const rel = tag.match(/rel=["']([^"']*)["']/i)?.[1]?.toLowerCase() ?? "";
    if (rel.split(/\s+/).some((part) => part.includes(relIncludes))) {
      const href = tag.match(/href=["']([^"']*)["']/i)?.[1];
      if (href) return href;
    }
  }
  return null;
}

function resolveAgainst(href: string, base: string): string | null {
  try {
    const u = new URL(href, base);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/* ------------------------- tech detection ------------------------- */

function detectCrawlTech(
  headers: Headers,
  html: string,
  cookieNames: string[],
): CrawlTechItem[] {
  const found = new Map<string, CrawlTechItem>();
  const add = (
    name: string,
    version: string | null,
    category: CrawlTechCategory,
    evidence: string,
  ) => {
    if (!found.has(name)) found.set(name, { name, version, category, evidence });
  };

  const body = html;
  const lower = html.toLowerCase();
  const serverRaw = headers.get("server") ?? "";
  const poweredRaw = headers.get("x-powered-by") ?? "";
  const server = serverRaw.toLowerCase();
  const powered = poweredRaw.toLowerCase();
  const generator = metaContent(html, "generator") ?? "";
  const generatorLower = generator.toLowerCase();

  /* Server / CDN */
  const nginx = server.match(/nginx(?:\/([0-9.]+))?/);
  if (nginx) add("Nginx", nginx[1] ?? null, "Server", `Server header "${serverRaw}"`);
  const apache = server.match(/apache(?:\/([0-9.]+))?/);
  if (apache) add("Apache", apache[1] ?? null, "Server", `Server header "${serverRaw}"`);
  if (server.includes("litespeed")) {
    add("LiteSpeed", null, "Server", `Server header "${serverRaw}"`);
  }
  const iis = server.match(/microsoft-iis\/([0-9.]+)/);
  if (iis) add("Microsoft IIS", iis[1], "Server", `Server header "${serverRaw}"`);
  if (server.includes("cloudflare") || headers.get("cf-ray")) {
    add("Cloudflare", null, "Server", headers.get("cf-ray") ? "CF-Ray header" : `Server header "${serverRaw}"`);
  }

  /* Language runtimes from headers */
  const phpPowered = poweredRaw.match(/php\/([0-9.]+)/i);
  const php = phpPowered ?? serverRaw.match(/php\/([0-9.]+)/i);
  if (php) {
    add("PHP", php[1], "Language", phpPowered ? "X-Powered-By header" : "Server header");
  }
  const aspNetVersion = headers.get("x-aspnet-version");
  if (aspNetVersion || powered.includes("asp.net")) {
    add("ASP.NET", aspNetVersion, "Framework", aspNetVersion ? "X-AspNet-Version header" : "X-Powered-By header");
  }
  if (powered.includes("express")) {
    add("Express", null, "Framework", "X-Powered-By header");
    add("Node.js", null, "Language", "Express stack");
  }
  if (powered.includes("next.js")) {
    add("Next.js", null, "Framework", "X-Powered-By header");
  }
  if (powered.includes("phusion passenger")) {
    add("Ruby on Rails", null, "Framework", "X-Powered-By header (Phusion Passenger)");
    add("Ruby", null, "Language", "Rails stack");
  }
  if (server.includes("werkzeug") || powered.includes("werkzeug")) {
    add("Python", null, "Language", "Werkzeug server");
  }
  const actix = serverRaw.match(/actix-web\/([0-9.]+)/i);
  if (actix) {
    add("Rust", null, "Language", "actix-web server");
    add("Actix Web", actix[1], "Framework", "Server header");
  }

  /* Cookie-based stack fingerprints (names only — values are never read).
     Header evidence above runs first, so a versioned entry wins the
     dedupe over a cookie-only entry for the same stack. */
  const cookieLower = cookieNames.map((n) => n.toLowerCase());
  if (cookieLower.includes("phpsessid")) {
    add("PHP", null, "Language", "PHPSESSID cookie");
  }
  if (
    cookieLower.some((n) => n.includes("laravel")) ||
    cookieLower.includes("xsrf-token")
  ) {
    add("Laravel", null, "Framework", "Laravel session cookie");
  }
  if (cookieLower.includes("jsessionid")) {
    add("Java", null, "Language", "JSESSIONID cookie");
  }
  if (cookieLower.includes("csrftoken")) {
    add("Django", null, "Framework", "csrftoken cookie");
    add("Python", null, "Language", "Django stack");
  }

  /* CMS + e-commerce platforms */
  const wpGenerator = generator.match(/wordpress\s*v?([0-9.]+)?/i);
  if (wpGenerator || lower.includes("wp-content") || lower.includes("wp-includes")) {
    let version = wpGenerator?.[1] ?? null;
    if (!version) {
      version =
        html.match(/wp-(?:includes|content)\/[^"'\s]*[?&]ver=([0-9.]+)/i)?.[1] ??
        null;
    }
    add(
      "WordPress",
      version,
      "CMS",
      wpGenerator ? `generator meta "${generator}"` : "wp-content / wp-includes assets",
    );
  }
  if (
    lower.includes("woocommerce") ||
    lower.includes("wc-block") ||
    lower.includes("add-to-cart")
  ) {
    const version =
      html.match(/plugins\/woocommerce\/[^"'\s]*[?&]ver=([0-9.]+)/i)?.[1] ?? null;
    add("WooCommerce", version, "E-commerce", "WooCommerce assets / markup");
  }
  if (
    lower.includes("cdn.shopify.com") ||
    lower.includes("shopify.theme") ||
    lower.includes("myshopify.com")
  ) {
    add("Shopify", null, "E-commerce", "cdn.shopify.com assets");
  }
  if (
    lower.includes("magento") ||
    lower.includes("mage/cookies") ||
    lower.includes("/static/version")
  ) {
    add("Magento", null, "E-commerce", "Magento markers in markup");
  }
  if (generatorLower.includes("joomla") || lower.includes("/media/jui/")) {
    const version = generator.match(/joomla!?\s*(?:-\s*)?v?([0-9.]+)?/i)?.[1] ?? null;
    add("Joomla", version, "CMS", generator ? `generator meta "${generator}"` : "/media/jui/ assets");
  }
  const drupalHeader = headers.get("x-generator") ?? "";
  if (
    generatorLower.includes("drupal") ||
    drupalHeader.toLowerCase().includes("drupal") ||
    lower.includes("/sites/default/files") ||
    lower.includes("drupalsettings")
  ) {
    const version =
      (generator.match(/drupal\s*v?([0-9.]+)?/i)?.[1] ??
        drupalHeader.match(/drupal\s*([0-9.]+)?/i)?.[1]) ||
      null;
    add("Drupal", version, "CMS", drupalHeader ? `X-Generator header "${drupalHeader}"` : "Drupal markers in markup");
  }
  const ghost = generator.match(/ghost\s*v?([0-9.]+)?/i);
  if (ghost || lower.includes("data-ghost")) {
    add("Ghost", ghost?.[1] ?? null, "CMS", `generator meta "${generator}"`);
  }
  const hugo = generator.match(/hugo\s*v?([0-9.]+)/i);
  if (hugo) add("Hugo", hugo[1], "Other", `generator meta "${generator}"`);
  const jekyll = generator.match(/jekyll\s*v?([0-9.]+)/i);
  if (jekyll) add("Jekyll", jekyll[1], "Other", `generator meta "${generator}"`);

  /* Frameworks / runtimes in markup */
  if (lower.includes("/_next/") || lower.includes("__next_data__")) {
    add("Next.js", null, "Framework", "/_next/ static assets");
  }
  if (lower.includes("/_nuxt/") || lower.includes("__nuxt__")) {
    add("Nuxt", null, "Framework", "/_nuxt/ assets / __NUXT__ state");
  }
  if (
    lower.includes("data-reactroot") ||
    lower.includes("_reactrootcontainer") ||
    lower.includes("react-dom")
  ) {
    const version =
      html.match(/react@([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] ??
      html.match(/react\/([0-9]+\.[0-9]+\.[0-9]+)\//i)?.[1] ??
      null;
    add("React", version, "Library", "React DOM markers in markup");
  }
  const vueVersion = html.match(/vue@([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] ?? null;
  if (vueVersion || lower.includes("__vue__") || lower.includes("vue.js")) {
    add("Vue", vueVersion, "Library", vueVersion ? `vue@${vueVersion} script` : "Vue markers in markup");
  }
  const ngVersion = html.match(/ng-version=["']([0-9.]+)["']/i)?.[1] ?? null;
  if (ngVersion || lower.includes("ng-app") || lower.includes("<app-root")) {
    add("Angular", ngVersion, "Framework", ngVersion ? `ng-version="${ngVersion}" attribute` : "Angular root element");
  }
  const astro = generator.match(/astro\s*v?([0-9.]+)?/i);
  if (astro || lower.includes("data-astro-")) {
    add("Astro", astro?.[1] ?? null, "Framework", astro ? `generator meta "${generator}"` : "data-astro attributes");
  }
  if (lower.includes("__sveltekit") || lower.includes("/_app/immutable/")) {
    add("SvelteKit", null, "Framework", "SvelteKit asset paths");
  } else if (lower.includes("svelte-") && lower.includes("__svelte")) {
    add("Svelte", null, "Framework", "Svelte markers in markup");
  }
  if (lower.includes("___gatsby") || generatorLower.includes("gatsby")) {
    const version = generator.match(/gatsby\s*v?([0-9.]+)?/i)?.[1] ?? null;
    add("Gatsby", version, "Framework", "Gatsby markers / generator meta");
  }
  if (
    cookieNames.some((n) => n.toLowerCase().includes("laravel") || n === "XSRF-TOKEN") ||
    lower.includes("laravel")
  ) {
    add("Laravel", null, "Framework", "Laravel cookie / markup markers");
  }
  if (lower.includes("csrfmiddlewaretoken") || cookieNames.includes("csrftoken")) {
    add("Django", null, "Framework", "Django CSRF token markers");
  }
  const hasTurboMarkers =
    lower.includes("turbolinks") || lower.includes("data-turbo");
  const hasCsrfMeta = /<meta[^>]+name=["']csrf-token["']/i.test(html);
  const hasRailsSessionCookie = cookieNames.some(
    (n) => n.toLowerCase() === "_session_id",
  );
  if (
    (hasTurboMarkers && hasCsrfMeta) ||
    (hasRailsSessionCookie && (hasTurboMarkers || hasCsrfMeta))
  ) {
    add(
      "Ruby on Rails",
      null,
      "Framework",
      hasRailsSessionCookie
        ? "_session_id cookie + Rails markers"
        : "Turbo / csrf-token meta markers",
    );
    add("Ruby", null, "Language", "Rails stack");
  }

  /* JS / CSS libraries */
  const jquery =
    html.match(/jquery[-@\/]([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] ?? null;
  if (jquery || lower.includes("jquery.min.js") || lower.includes("jquery.js")) {
    add("jQuery", jquery, "Library", jquery ? `jquery-${jquery} script` : "jQuery script include");
  }
  const bootstrap =
    html.match(/bootstrap[@\/]([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] ?? null;
  if (bootstrap || lower.includes("bootstrap.min.css") || lower.includes("bootstrap.css")) {
    add("Bootstrap", bootstrap, "Library", bootstrap ? `bootstrap@${bootstrap} assets` : "Bootstrap stylesheet");
  }
  if (lower.includes("cdn.tailwindcss.com") || lower.includes("tailwindcss") || lower.includes("tailwind.css")) {
    add("Tailwind CSS", null, "Library", "Tailwind CSS include");
  }
  const gsap = html.match(/gsap[@\/]([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] ?? null;
  if (gsap || lower.includes("gsap.min.js")) {
    add("GSAP", gsap, "Library", gsap ? `gsap@${gsap} script` : "GSAP script include");
  }

  /* Analytics / marketing */
  const ga4 = html.match(/\b(G-[A-Z0-9]{6,})\b/)?.[1] ?? null;
  if (ga4 || lower.includes("googletagmanager.com/gtag") || lower.includes("gtag(")) {
    add("Google Analytics 4", null, "Analytics", ga4 ? `measurement id ${ga4}` : "gtag snippet");
  }
  const ua = html.match(/\b(UA-\d+-\d+)\b/)?.[1] ?? null;
  if (ua) add("Google Analytics (UA)", null, "Analytics", `tracking id ${ua}`);
  const gtm = html.match(/\b(GTM-[A-Z0-9]+)\b/)?.[1] ?? null;
  if (gtm) add("Google Tag Manager", null, "Analytics", `container id ${gtm}`);
  if (lower.includes("connect.facebook.net") && lower.includes("fbq")) {
    const pixelId = html.match(/fbq\(\s*['"]init['"]\s*,\s*['"](\d+)['"]/)?.[1] ?? null;
    add("Meta Pixel", null, "Analytics", pixelId ? `pixel id ${pixelId}` : "fbq snippet");
  }

  const categoryOrder: CrawlTechCategory[] = [
    "CMS",
    "E-commerce",
    "Framework",
    "Library",
    "Language",
    "Server",
    "Analytics",
    "Other",
  ];
  return [...found.values()].sort(
    (a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category),
  );
}

/* ------------------------- site-kind ------------------------------ */

function classifySite(
  html: string,
  finalUrl: string,
  tech: CrawlTechItem[],
): { kind: CrawlSiteKind; signals: string[] } {
  const lower = html.toLowerCase();
  const techNames = new Set(tech.map((t) => t.name));
  const scores = new Map<CrawlSiteKind, number>();
  const signals: string[] = [];
  const hit = (kind: CrawlSiteKind, points: number, signal: string) => {
    scores.set(kind, (scores.get(kind) ?? 0) + points);
    if (!signals.includes(signal)) signals.push(signal);
  };

  let pathname = "";
  try {
    pathname = new URL(finalUrl).pathname.toLowerCase();
  } catch {
    /* keep empty */
  }

  /* e-commerce — Shopify/Magento are store-only platforms (strong signal);
     WooCommerce is a plugin that can ride on any WordPress site (weak alone,
     it needs transactional signals below to win). */
  for (const name of ["Shopify", "Magento"]) {
    if (techNames.has(name)) hit("e-commerce", 3, `${name} markers`);
  }
  if (techNames.has("WooCommerce")) hit("e-commerce", 1, "WooCommerce markers");
  if (lower.includes("add to cart") || lower.includes("add-to-cart")) {
    hit("e-commerce", 2, "add-to-cart controls");
  }
  if (/"@type"\s*:\s*"product"/.test(lower) || lower.includes("schema.org/product")) {
    hit("e-commerce", 2, "Product schema");
  }
  if (lower.includes("/checkout") || lower.includes("/cart")) {
    hit("e-commerce", 1, "cart / checkout paths");
  }

  /* blog / news */
  if (lower.includes("blogposting") || lower.includes('"@type":"article"') || lower.includes('"@type": "article"')) {
    hit("blog", 2, "article schema (BlogPosting)");
  }
  if (lower.includes("newsarticle")) hit("news", 3, "NewsArticle schema");
  if (pathname.includes("/blog/") || pathname.endsWith("/blog")) {
    hit("blog", 2, "/blog/ path");
  }
  if (pathname.includes("/news/")) hit("news", 1, "/news/ path");
  if (lower.includes("article:published_time") || lower.includes("article:published")) {
    hit("blog", 2, "article timestamps");
    hit("news", 1, "article timestamps");
  }
  const articleTags = (lower.match(/<article[\s>]/g) ?? []).length;
  if (articleTags >= 2) hit("blog", 1, "multiple <article> entries");
  if (techNames.has("Ghost") || techNames.has("WordPress")) {
    hit("blog", 1, "publishing platform (CMS)");
  }

  /* forum */
  for (const marker of ["discourse", "xenforo", "phpbb", "vbulletin", "mybb"]) {
    if (lower.includes(marker)) {
      hit("forum", 3, `${marker} forum markers`);
      break;
    }
  }
  if (lower.includes("viewtopic")) {
    hit("forum", 2, "forum thread links");
  }
  if (lower.includes("/forum")) {
    // A lone link to a forum section is common on company/product sites —
    // weak evidence on its own.
    hit("forum", 1, "forum section link");
  }

  /* documentation */
  if (pathname.includes("/docs") || pathname.includes("/documentation")) {
    hit("documentation", 2, "docs path");
  }
  for (const marker of ["docusaurus", "gitbook", "readthedocs", "mkdocs", "vuepress"]) {
    if (lower.includes(marker)) {
      hit("documentation", 3, `${marker} markers`);
      break;
    }
  }
  if (lower.includes("on this page")) hit("documentation", 1, "docs table of contents");

  /* portfolio */
  if (pathname.includes("/portfolio") || pathname.includes("/work")) {
    hit("portfolio", 2, "portfolio / work path");
  }
  if (lower.includes("case study") || lower.includes("case-study")) {
    hit("portfolio", 1, "case studies");
  }
  if (lower.includes("behance.net") || lower.includes("dribbble.com")) {
    hit("portfolio", 1, "design portfolio links");
  }

  /* company */
  if (lower.includes('"@type":"organization"') || lower.includes('"@type": "organization"')) {
    hit("company", 2, "Organization schema");
  }
  if (lower.includes("/about") && lower.includes("/contact")) {
    hit("company", 1, "about + contact pages");
  }
  if (lower.includes("our services") || lower.includes("about us")) {
    hit("company", 1, "company copy (services / about)");
  }

  /* landing */
  if (
    lower.includes("get started") ||
    lower.includes("sign up free") ||
    lower.includes("try it free") ||
    lower.includes("start free trial")
  ) {
    hit("landing", 1, "marketing call-to-action");
  }
  if (lower.includes('id="pricing"') || lower.includes("/pricing")) {
    hit("landing", 1, "pricing table");
    hit("company", 1, "pricing table");
  }

  /* web-app */
  const spaFramework = ["Next.js", "Nuxt", "Angular", "SvelteKit", "Gatsby"].some(
    (n) => techNames.has(n),
  );
  if (
    spaFramework &&
    (lower.includes("sign in") || lower.includes("log in") || lower.includes("/dashboard"))
  ) {
    hit("web-app", 2, "app framework + sign-in links");
  }
  const visibleText = decodeEntities(html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " "));
  if (spaFramework && visibleText.length < 600) {
    hit("web-app", 1, "client-rendered app shell");
  }

  let best: CrawlSiteKind = "unknown";
  let bestScore = 0;
  for (const [kind, score] of scores) {
    if (score > bestScore) {
      best = kind;
      bestScore = score;
    }
  }
  if (bestScore < 2) best = "unknown";
  return { kind: best, signals: signals.slice(0, 8) };
}

/* ------------------------- links + crawl -------------------------- */

const ASSET_PATH_RE =
  /\.(?:png|jpe?g|gif|svg|webp|avif|css|js|mjs|ico|zip|gz|tar|mp4|webm|mp3|wav|woff2?|ttf|eot|pdf|xml|json|txt|rss|atom)(?:$|\?)/i;

function extractLinks(
  html: string,
  baseUrl: string,
): {
  internalUrls: string[];
  externalCount: number;
  externalHosts: string[];
} {
  const baseHost = new URL(baseUrl).hostname;
  const internal = new Set<string>();
  const external = new Set<string>();
  const hostCounts = new Map<string, number>();
  const hrefRe = /<a\s[^>]*?href\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(html)) !== null) {
    const href = m[1].trim();
    if (!href || href.startsWith("#")) continue;
    if (/^(?:mailto|tel|sms|javascript|data):/i.test(href)) continue;
    const resolved = resolveAgainst(href, baseUrl);
    if (!resolved) continue;
    const host = new URL(resolved).hostname;
    if (host === baseHost) {
      internal.add(resolved);
    } else {
      external.add(resolved);
      hostCounts.set(host, (hostCounts.get(host) ?? 0) + 1);
    }
  }
  const externalHosts = [...hostCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([host]) => host);
  return {
    internalUrls: [...internal],
    externalCount: external.size,
    externalHosts,
  };
}

async function probeExists(origin: string, path: string): Promise<boolean> {
  try {
    const outcome = await safeFetch(`${origin}${path}`, false, {
      timeoutMs: CRAWL_PAGE_TIMEOUT_MS,
    });
    return outcome.status === 200;
  } catch {
    return false;
  }
}

async function runCheck(input: URL): Promise<CrawlResult> {
  const inputUrl = input.toString();
  const startedAt = performance.now();
  let main: FetchOutcome;
  try {
    main = await fetchCheckTarget(input, {
      capBytes: CRAWL_BODY_CAP_BYTES,
      timeoutMs: FETCH_TIMEOUT_MS,
    });
  } catch (err) {
    if ((err as { status?: number }).status === 403) throw err;
    const wrapped = new Error("Target unreachable") as Error & { status?: number };
    wrapped.status = 502;
    throw wrapped;
  }
  const responseMs = Math.round(performance.now() - startedAt);
  const html = main.bodyText ?? "";
  const finalUrl = main.url;
  const origin = new URL(finalUrl).origin;

  const cookieNames: string[] = [];
  try {
    for (const raw of main.headers.getSetCookie()) {
      const name = raw.split("=")[0]?.trim();
      if (name) cookieNames.push(name);
    }
  } catch {
    /* getSetCookie unavailable — ignore */
  }

  const title = extractTitle(html);
  const description = metaContent(html, "description");
  const generator = metaContent(html, "generator");
  const pageLang =
    html.match(/<html[^>]*\blang=["']([^"']+)["']/i)?.[1]?.trim() ?? null;
  const canonicalHref = linkTagHref(html, "canonical");
  const canonicalUrl = canonicalHref
    ? resolveAgainst(canonicalHref, finalUrl)
    : null;
  const faviconHref = linkTagHref(html, "icon");
  const faviconUrl = faviconHref
    ? resolveAgainst(faviconHref, finalUrl)
    : `${origin}/favicon.ico`;

  const [hasRobots, hasSitemap] = await Promise.all([
    probeExists(origin, "/robots.txt"),
    probeExists(origin, "/sitemap.xml"),
  ]);

  const technologies = detectCrawlTech(main.headers, html, cookieNames);
  const siteKind = classifySite(html, finalUrl, technologies);

  const { internalUrls, externalCount, externalHosts } = extractLinks(html, finalUrl);
  const finalNormalized = finalUrl.replace(/\/$/, "");
  const candidates = internalUrls
    .filter((u) => u.replace(/\/$/, "") !== finalNormalized)
    .filter((u) => {
      try {
        return !ASSET_PATH_RE.test(new URL(u).pathname);
      } catch {
        return false;
      }
    })
    .slice(0, CRAWL_MAX_PAGES);

  const settledPages = await Promise.allSettled(
    candidates.map(async (pageUrl) => {
      const outcome = await safeFetch(pageUrl, true, {
        capBytes: CRAWL_PAGE_CAP_BYTES,
        timeoutMs: CRAWL_PAGE_TIMEOUT_MS,
      });
      return {
        url: outcome.url,
        status: outcome.status,
        title: extractTitle(outcome.bodyText ?? ""),
      };
    }),
  );
  const crawledPages = settledPages.map((outcome, i) =>
    outcome.status === "fulfilled"
      ? outcome.value
      : { url: candidates[i], status: null, title: null },
  );

  return {
    command: "check",
    overview: {
      inputUrl,
      finalUrl,
      httpStatus: main.status,
      responseMs,
      pageSizeBytes: Buffer.byteLength(html, "utf8"),
      contentType: main.headers.get("content-type"),
      title,
      description,
      pageLang,
      generator,
      canonicalUrl,
      hasRobots,
      hasSitemap,
      faviconUrl,
    },
    siteKind,
    technologies,
    pages: [{ url: finalUrl, status: main.status, title }, ...crawledPages],
    links: {
      internal: internalUrls.length,
      external: externalCount,
      externalHosts,
    },
  };
}

function commandErrorResponse(err: unknown): NextResponse {
  const status = (err as { status?: number }).status;
  if (status === 403) {
    return NextResponse.json(
      { error: "Target resolves to a non-public address — blocked" },
      { status: 403 },
    );
  }
  if (status === 502) {
    return NextResponse.json({ error: "Target unreachable" }, { status: 502 });
  }
  return NextResponse.json({ error: "Scan failed" }, { status: 500 });
}

/* ------------------------------------------------------------------ */
/* POST handler                                                        */
/* ------------------------------------------------------------------ */

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record = (body ?? {}) as {
    command?: unknown;
    domain?: unknown;
    target?: unknown;
  };
  const command = typeof record.command === "string" ? record.command : "";
  if (!(ALLOWLIST as readonly string[]).includes(command)) {
    return NextResponse.json(
      { error: `Unknown command "${command}"` },
      { status: 400 },
    );
  }

  if (command === "check") {
    const rawTarget =
      typeof record.target === "string"
        ? record.target
        : typeof record.domain === "string"
          ? record.domain
          : "";
    const parsed = parseCheckTarget(rawTarget);
    if (!parsed) {
      return NextResponse.json(
        {
          error:
            "Invalid URL — paste a full URL like https://example.com or a bare domain",
        },
        { status: 400 },
      );
    }
    const targetGuard = await assertPublicHost(parsed.host);
    if (!targetGuard.ok) {
      return NextResponse.json(
        { error: targetGuard.error },
        { status: targetGuard.status },
      );
    }
    try {
      return NextResponse.json(await runCheck(parsed.url));
    } catch (err) {
      return commandErrorResponse(err);
    }
  }

  const rawDomain = typeof record.domain === "string" ? record.domain : "";
  const domain = normalizeDomain(rawDomain);
  if (!domain) {
    return NextResponse.json(
      { error: "Invalid domain — enter a public hostname like example.com" },
      { status: 400 },
    );
  }

  const guard = await assertPublicHost(domain);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const cmd = command as Command;
    if (cmd === "recon") {
      return NextResponse.json(await runRecon(domain));
    }
    if (cmd === "headers") {
      return NextResponse.json(await runHeaders(domain));
    }
    if (cmd === "dns") {
      return NextResponse.json(await runDns(domain));
    }
    const ssl = await runSsl(domain).catch(() => null);
    if (!ssl) {
      return NextResponse.json(
        { error: "TLS handshake failed — no certificate retrieved" },
        { status: 502 },
      );
    }
    return NextResponse.json(ssl);
  } catch (err) {
    return commandErrorResponse(err);
  }
}
