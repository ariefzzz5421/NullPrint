import { NextResponse, connection } from "next/server";

// Note: no `runtime` segment export — the project's next.config enables
// Cache Components, which forbids it; route handlers run on the Node.js
// runtime by default.
export const maxDuration = 30;

const FETCH_TIMEOUT_MS = 8000;
const KEV_FEED_URL =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
const NVD_BASE_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0";
const NVD_RESULTS_PER_PAGE = 40;
const KEV_LIMIT = 25;
const RECENT_LIMIT = 60;
const RECENT_WINDOW_DAYS = 30;

export interface CveEntry {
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

function nvdUrl(id: string): string {
  return `https://nvd.nist.gov/vuln/detail/${id}`;
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { accept: "application/json" },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`Upstream ${res.status} for ${url}`);
  return res.json();
}

/* ------------------------------------------------------------------ */
/* CISA KEV                                                            */
/* ------------------------------------------------------------------ */

interface KevRecord {
  cveID?: string;
  vendorProject?: string;
  product?: string;
  vulnerabilityName?: string;
  shortDescription?: string;
  dateAdded?: string;
  dueDate?: string;
  knownRansomwareCampaignUse?: string;
}

async function fetchKev(): Promise<CveEntry[]> {
  const data = (await fetchJson(KEV_FEED_URL)) as {
    vulnerabilities?: KevRecord[];
  };
  const records = Array.isArray(data?.vulnerabilities)
    ? data.vulnerabilities
    : [];
  return records
    .filter((r) => typeof r.cveID === "string" && r.cveID.length > 0)
    .sort((a, b) => (b.dateAdded ?? "").localeCompare(a.dateAdded ?? ""))
    .slice(0, KEV_LIMIT)
    .map((r) => ({
      id: r.cveID as string,
      source: "KEV" as const,
      vendor: r.vendorProject ?? null,
      product: r.product ?? null,
      title: r.vulnerabilityName ?? null,
      description: r.shortDescription ?? "",
      published: r.dateAdded ?? "",
      dueDate: r.dueDate ?? null,
      ransomware: r.knownRansomwareCampaignUse === "Known",
      severity: null,
      cvss: null,
      cwe: null,
      url: nvdUrl(r.cveID as string),
    }));
}

/* ------------------------------------------------------------------ */
/* NVD recent critical / high                                          */
/* ------------------------------------------------------------------ */

interface NvdDescription {
  lang?: string;
  value?: string;
}

interface NvdCvssData {
  baseScore?: number;
  baseSeverity?: string;
}

interface NvdCve {
  id?: string;
  published?: string;
  descriptions?: NvdDescription[];
  metrics?: {
    cvssMetricV31?: { cvssData?: NvdCvssData }[];
    cvssMetricV30?: { cvssData?: NvdCvssData }[];
  };
  weaknesses?: { description?: NvdDescription[] }[];
}

function englishDescription(descriptions?: NvdDescription[]): string {
  if (!Array.isArray(descriptions)) return "";
  const en =
    descriptions.find((d) => d.lang === "en") ?? descriptions[0];
  return typeof en?.value === "string" ? en.value : "";
}

function extractCvss(cve: NvdCve): {
  cvss: number | null;
  severity: "Critical" | "High" | null;
} {
  const metric =
    cve.metrics?.cvssMetricV31?.[0]?.cvssData ??
    cve.metrics?.cvssMetricV30?.[0]?.cvssData;
  const score =
    typeof metric?.baseScore === "number" ? metric.baseScore : null;
  const sevRaw = (metric?.baseSeverity ?? "").toUpperCase();
  const severity =
    sevRaw === "CRITICAL" ? "Critical" : sevRaw === "HIGH" ? "High" : null;
  return { cvss: score, severity };
}

function extractCwe(cve: NvdCve): string | null {
  if (!Array.isArray(cve.weaknesses)) return null;
  for (const weakness of cve.weaknesses) {
    for (const desc of weakness.description ?? []) {
      const value = desc.value ?? "";
      if (/^CWE-\d+$/.test(value)) return value;
    }
  }
  return null;
}

async function fetchNvdSeverity(
  severity: "CRITICAL" | "HIGH",
  startIso: string,
  endIso: string,
): Promise<CveEntry[]> {
  const params = new URLSearchParams({
    pubStartDate: startIso,
    pubEndDate: endIso,
    cvssV3Severity: severity,
    resultsPerPage: String(NVD_RESULTS_PER_PAGE),
  });
  const data = (await fetchJson(`${NVD_BASE_URL}?${params.toString()}`)) as {
    vulnerabilities?: { cve?: NvdCve }[];
  };
  const list = Array.isArray(data?.vulnerabilities) ? data.vulnerabilities : [];
  const entries: CveEntry[] = [];
  for (const item of list) {
    const cve = item?.cve;
    if (!cve || typeof cve.id !== "string" || !cve.id) continue;
    const { cvss, severity: sev } = extractCvss(cve);
    entries.push({
      id: cve.id,
      source: "NVD",
      vendor: null,
      product: null,
      title: null,
      description: englishDescription(cve.descriptions),
      published: cve.published ?? "",
      dueDate: null,
      ransomware: false,
      severity: sev,
      cvss,
      cwe: extractCwe(cve),
      url: nvdUrl(cve.id),
    });
  }
  return entries;
}

async function fetchNvdRecent(): Promise<CveEntry[]> {
  const now = new Date();
  const start = new Date(now.getTime() - RECENT_WINDOW_DAYS * 86_400_000);
  const startIso = start.toISOString();
  const endIso = now.toISOString();
  const [critical, high] = await Promise.all([
    fetchNvdSeverity("CRITICAL", startIso, endIso).catch(() => []),
    fetchNvdSeverity("HIGH", startIso, endIso).catch(() => []),
  ]);
  if (critical.length === 0 && high.length === 0) {
    throw new Error("NVD returned no data");
  }
  const byId = new Map<string, CveEntry>();
  for (const entry of [...critical, ...high]) {
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()]
    .sort((a, b) => b.published.localeCompare(a.published))
    .slice(0, RECENT_LIMIT);
}

/* ------------------------------------------------------------------ */
/* GET handler                                                         */
/* ------------------------------------------------------------------ */

export async function GET() {
  // Fetch live feeds per request (upstream responses are Data-Cached for
  // an hour via `next: { revalidate }` in fetchJson) instead of baking
  // the feed into a build-time prerender.
  await connection();
  const [kevResult, nvdResult] = await Promise.allSettled([
    fetchKev(),
    fetchNvdRecent(),
  ]);

  const kev = kevResult.status === "fulfilled" ? kevResult.value : [];
  const recent = nvdResult.status === "fulfilled" ? nvdResult.value : [];
  const kevAvailable = kevResult.status === "fulfilled";
  const nvdAvailable = nvdResult.status === "fulfilled";

  if (!kevAvailable && !nvdAvailable) {
    return NextResponse.json(
      { error: "CVE feeds unavailable — both CISA KEV and NVD failed" },
      { status: 502 },
    );
  }

  return NextResponse.json({
    kev,
    recent,
    fetchedAt: new Date().toISOString(),
    kevAvailable,
    nvdAvailable,
  });
}
