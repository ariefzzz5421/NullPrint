export interface TechItem {
  slug: string;
  name: string;
  role: string;
}

export interface PathProbe {
  path: string;
  status: number | null;
  note?: string;
  exposed?: boolean;
}

export interface ReconResult {
  command: "recon";
  domain: string;
  url: string;
  status: number;
  redirected: boolean;
  server: string | null;
  poweredBy: string | null;
  contentType: string | null;
  cookies: string[];
  cdn: string | null;
  tech: TechItem[];
  paths: PathProbe[];
  robots: { exists: boolean; disallowCount: number };
}

export interface HeaderAudit {
  name: string;
  present: boolean;
  value: string | null;
  points: number;
  maxPoints: number;
  status: "ok" | "warn" | "missing";
  note?: string;
}

export interface HeadersResult {
  command: "headers";
  domain: string;
  url: string;
  status: number;
  score: number;
  grade: string;
  headers: HeaderAudit[];
}

export interface MxRecord {
  exchange: string;
  priority: number;
}

export interface DnsResult {
  command: "dns";
  domain: string;
  A: string[];
  AAAA: string[];
  MX: MxRecord[];
  NS: string[];
  TXT: string[];
  CNAME: string[];
}

export interface SslResult {
  command: "ssl";
  domain: string;
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  protocol: string | null;
  authorized: boolean;
  fingerprint256: string;
}

export type CrawlSiteKind =
  | "e-commerce"
  | "blog"
  | "news"
  | "company"
  | "portfolio"
  | "forum"
  | "documentation"
  | "landing"
  | "web-app"
  | "unknown";

export type CrawlTechCategory =
  | "CMS"
  | "Framework"
  | "Library"
  | "Server"
  | "Analytics"
  | "Language"
  | "E-commerce"
  | "Other";

export interface CrawlTechItem {
  name: string;
  version: string | null;
  category: CrawlTechCategory;
  evidence: string;
}

export interface CrawlOverview {
  inputUrl: string;
  finalUrl: string;
  httpStatus: number;
  responseMs: number;
  pageSizeBytes: number;
  contentType: string | null;
  title: string | null;
  description: string | null;
  pageLang: string | null;
  generator: string | null;
  canonicalUrl: string | null;
  hasRobots: boolean;
  hasSitemap: boolean;
  faviconUrl: string | null;
}

export interface CrawlPageEntry {
  url: string;
  status: number | null;
  title: string | null;
}

export interface CrawlResult {
  command: "check";
  overview: CrawlOverview;
  siteKind: { kind: CrawlSiteKind; signals: string[] };
  technologies: CrawlTechItem[];
  pages: CrawlPageEntry[];
  links: { internal: number; external: number; externalHosts: string[] };
}

export interface ApiError {
  error: string;
}
