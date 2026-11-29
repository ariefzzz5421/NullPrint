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

export interface ApiError {
  error: string;
}
