import { NextResponse, type NextRequest } from "next/server";
import { lookup, resolve4, resolve6, resolveCname, resolveMx, resolveNs, resolveTxt } from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";
import type {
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

const ALLOWLIST = ["recon", "headers", "dns", "ssl"] as const;
type Command = (typeof ALLOWLIST)[number];

const FETCH_TIMEOUT_MS = 8000;
const BODY_CAP_BYTES = 64 * 1024;
const MAX_REDIRECTS = 3;
const USER_AGENT = "NullPrint-Scanner/1.0 (+https://nullprint.local)";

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

async function readBodyCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < BODY_CAP_BYTES) {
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
    .subarray(0, BODY_CAP_BYTES)
    .toString("utf8");
}

async function safeFetch(
  initialUrl: string,
  readBody: boolean,
): Promise<FetchOutcome> {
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
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": USER_AGENT, accept: "*/*" },
    });
    const isRedirect = res.status >= 300 && res.status < 400;
    const location = res.headers.get("location");
    if (isRedirect && location && hop < MAX_REDIRECTS) {
      redirected = true;
      current = new URL(location, current);
      continue;
    }
    const bodyText = readBody ? await readBodyCapped(res) : null;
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
/* POST handler                                                        */
/* ------------------------------------------------------------------ */

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record = (body ?? {}) as { command?: unknown; domain?: unknown };
  const command = typeof record.command === "string" ? record.command : "";
  if (!(ALLOWLIST as readonly string[]).includes(command)) {
    return NextResponse.json(
      { error: `Unknown command "${command}"` },
      { status: 400 },
    );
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
    const status = (err as { status?: number }).status;
    if (status === 403) {
      return NextResponse.json(
        { error: "Target resolves to a non-public address — blocked" },
        { status: 403 },
      );
    }
    if (status === 502) {
      return NextResponse.json(
        { error: "Target unreachable" },
        { status: 502 },
      );
    }
    return NextResponse.json({ error: "Scan failed" }, { status: 500 });
  }
}
