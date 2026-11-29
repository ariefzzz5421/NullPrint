export type AdvisoryCategory =
  | "Headers"
  | "Transport"
  | "DNS"
  | "Exposure"
  | "OWASP";

export type Severity = "Critical" | "High" | "Medium" | "Low";

export interface AdvisorySource {
  label: string;
  url: string;
}

export interface Advisory {
  slug: string;
  title: string;
  category: AdvisoryCategory;
  severity: Severity;
  summary: string;
  overview: string[];
  detection: string[];
  remediation: string[];
  sources: AdvisorySource[];
}

export const ADVISORY_CATEGORIES: AdvisoryCategory[] = [
  "Headers",
  "Transport",
  "DNS",
  "Exposure",
  "OWASP",
];

export const advisories: Advisory[] = [
  {
    slug: "missing-security-headers",
    title: "Missing HTTP Security Headers",
    category: "Headers",
    severity: "High",
    summary:
      "Responses ship without the baseline hardening headers — CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy and Permissions-Policy — leaving browser-side protections switched off.",
    overview: [
      "HTTP security headers instruct the browser to enforce protections that the server cannot apply on its own: restricting where scripts may load from, forcing HTTPS, blocking framing, and preventing MIME-type sniffing. They cost nothing to serve and are checked by every major scanner.",
      "When the whole set is absent, a single weakness elsewhere — a reflected XSS, an HTTP downgrade, a sniffed upload — becomes significantly easier to exploit because the browser's second line of defense was never enabled.",
    ],
    detection: [
      "Request the target root document and inspect the response header block.",
      "Flag each of the six baseline headers that is absent: Content-Security-Policy, Strict-Transport-Security, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy.",
      "Score the set as a whole — a site missing most of the baseline is treated as unhardened even if no single omission is critical.",
    ],
    remediation: [
      "Add the full baseline header set at the edge (CDN, load balancer or reverse proxy) so every response inherits it.",
      "Start with Content-Security-Policy in report-only mode, then enforce once violations are clean.",
      "Set Strict-Transport-Security with max-age of at least 31536000 on all HTTPS responses.",
      "Set X-Content-Type-Options: nosniff and a restrictive Referrer-Policy such as strict-origin-when-cross-origin.",
      "Re-scan after deployment and monitor for regressions in CI.",
    ],
    sources: [
      {
        label: "OWASP — HTTP Headers Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html",
      },
      {
        label: "Mozilla Observatory",
        url: "https://observatory.mozilla.org/",
      },
      {
        label: "MDN — Strict-Transport-Security",
        url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security",
      },
    ],
  },
  {
    slug: "misconfigured-csp",
    title: "Misconfigured Content Security Policy",
    category: "Headers",
    severity: "High",
    summary:
      "A CSP header exists but is weakened by 'unsafe-inline', 'unsafe-eval' or wildcard sources in script-src / default-src, which largely cancels the protection it is meant to provide.",
    overview: [
      "Content Security Policy is the strongest browser defense against cross-site scripting, but its value depends entirely on the directives served. A policy that allows 'unsafe-inline' or 'unsafe-eval' in script-src permits injected inline scripts and eval() calls to run — exactly what CSP exists to stop.",
      "Wildcard sources (*. or data:) in script directives have the same effect: any origin, including attacker-controlled ones, may supply executable code to the page.",
    ],
    detection: [
      "Fetch the Content-Security-Policy response header and parse its directives.",
      "Inspect script-src, falling back to default-src when script-src is absent.",
      "Flag 'unsafe-inline', 'unsafe-eval', bare * sources and data: in the effective script source list.",
    ],
    remediation: [
      "Remove 'unsafe-inline' and 'unsafe-eval' from script-src; replace inline scripts with external files or nonce/hash-based allowances.",
      "Replace wildcard sources with an explicit allowlist of trusted origins.",
      "Set default-src 'self' as the baseline and loosen individual directives only where required.",
      "Use Content-Security-Policy-Report-Only with a reporting endpoint to catch breakage before enforcing.",
      "Add object-src 'none' and base-uri 'self' to close common bypass paths.",
    ],
    sources: [
      {
        label: "OWASP — Content Security Policy Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html",
      },
      {
        label: "MDN — Content Security Policy guide",
        url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP",
      },
      {
        label: "MDN — Content-Security-Policy reference",
        url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy",
      },
    ],
  },
  {
    slug: "clickjacking",
    title: "Missing Clickjacking Protection",
    category: "Headers",
    severity: "Medium",
    summary:
      "No X-Frame-Options header and no CSP frame-ancestors directive — any site can embed the application in an iframe and trick users into clicking disguised UI.",
    overview: [
      "Clickjacking (UI redressing) loads a target page inside a transparent iframe on an attacker page and overlays decoy content, so a victim's click lands on a hidden button — transferring money, changing settings or granting permissions.",
      "Two equivalent defenses exist: the legacy X-Frame-Options header (DENY or SAMEORIGIN) and the modern CSP frame-ancestors directive. Serving neither leaves framing completely unrestricted.",
    ],
    detection: [
      "Check the response for an X-Frame-Options header with value DENY or SAMEORIGIN.",
      "If absent, parse Content-Security-Policy for a frame-ancestors directive.",
      "Flag the page when both mechanisms are missing.",
    ],
    remediation: [
      "Serve X-Frame-Options: DENY on applications that are never meant to be framed, or SAMEORIGIN where self-framing is required.",
      "Add frame-ancestors 'none' (or 'self') to the Content Security Policy as the modern equivalent.",
      "Apply the headers at the edge so error pages and redirects are covered too.",
      "For highly sensitive actions, keep server-side confirmations that do not rely on framing defenses alone.",
    ],
    sources: [
      {
        label: "OWASP — Clickjacking Defense Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html",
      },
      {
        label: "MDN — X-Frame-Options",
        url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options",
      },
    ],
  },
  {
    slug: "weak-tls",
    title: "Weak SSL/TLS Ciphers & Protocols",
    category: "Transport",
    severity: "High",
    summary:
      "The server still negotiates obsolete protocol versions (SSLv3, TLS 1.0/1.1) or weak cipher suites, exposing encrypted traffic to downgrade and decryption attacks.",
    overview: [
      "TLS 1.0 and 1.1 were formally deprecated in 2021 (RFC 8996) and are vulnerable to attacks such as BEAST and POODLE-class downgrade techniques. Servers that keep them enabled for compatibility silently weaken every connection that negotiates down to them.",
      "Weak cipher suites — RC4, 3DES, export-grade and NULL ciphers, and RSA key exchange without forward secrecy — similarly allow recorded traffic to be decrypted later or tampered with in transit.",
    ],
    detection: [
      "Complete a TLS handshake and record the negotiated protocol version.",
      "Inspect the certificate: issuer, subject, validity window and days remaining.",
      "Flag protocol versions below TLS 1.2, expired or untrusted chains, and certificates expiring within 30 days as a warning.",
      "Deep cipher enumeration requires a dedicated probe (e.g. SSL Labs); a handshake check identifies the negotiated floor.",
    ],
    remediation: [
      "Disable SSLv3, TLS 1.0 and TLS 1.1; serve TLS 1.2 and TLS 1.3 only.",
      "Use a maintained configuration baseline such as the Mozilla intermediate profile.",
      "Prefer ECDHE key exchange with AEAD ciphers (AES-GCM, ChaCha20-Poly1305) for forward secrecy.",
      "Automate certificate renewal (e.g. ACME) and alert at 30, 14 and 7 days before expiry.",
      "Enable HSTS once HTTPS is enforced everywhere so browsers refuse plaintext downgrade.",
    ],
    sources: [
      {
        label: "OWASP — Transport Layer Security Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html",
      },
      {
        label: "Mozilla SSL Configuration Generator",
        url: "https://ssl-config.mozilla.org/",
      },
      {
        label: "Qualys SSL Labs — SSL Server Test",
        url: "https://www.ssllabs.com/ssltest/",
      },
    ],
  },
  {
    slug: "subdomain-takeover",
    title: "Subdomain Takeover via Dangling DNS",
    category: "DNS",
    severity: "High",
    summary:
      "A subdomain's CNAME points at a third-party service (S3, GitHub Pages, Heroku, Azure…) whose resource has been deleted — anyone can re-register it and serve content under your domain.",
    overview: [
      "Subdomain takeover happens when DNS still delegates a name to an external service after the underlying resource is deprovisioned. The dangling record is an open invitation: an attacker claims the same resource name on the provider and instantly controls a trusted subdomain.",
      "Content served from a taken-over subdomain inherits the parent domain's reputation and often its cookie scope, enabling phishing, session theft and bypass of domain-based allowlists.",
    ],
    detection: [
      "Enumerate subdomains and collect their CNAME records.",
      "Resolve each CNAME target and compare it against known third-party service fingerprints.",
      "Request the subdomain over HTTP(S) — provider-specific 'not found' responses (e.g. NoSuchBucket, 'no such app') indicate a claimable resource.",
      "Treat any CNAME whose target no longer resolves or returns a provider 404 as a takeover candidate.",
    ],
    remediation: [
      "Remove DNS records for decommissioned services at the same time the resource is deleted — make it part of the teardown checklist.",
      "Audit the zone regularly for CNAMEs pointing at third-party providers and verify each target still belongs to you.",
      "Where the provider supports it, verify domain ownership with TXT records so resources cannot be claimed anonymously.",
      "Avoid wildcard DNS entries that delegate unclaimed names by default.",
    ],
    sources: [
      {
        label: "OWASP WSTG — Test for Subdomain Takeover",
        url: "https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/02-Configuration_and_Deployment_Management_Testing/10-Test_for_Subdomain_Takeover",
      },
      {
        label: "Can I Take Over XYZ — service fingerprint registry",
        url: "https://github.com/EdOverflow/can-i-take-over-xyz",
      },
    ],
  },
  {
    slug: "server-version-disclosure",
    title: "Server & Technology Version Disclosure",
    category: "Exposure",
    severity: "Low",
    summary:
      "Server, X-Powered-By and generator banners advertise exact software and versions, giving attackers a free fingerprint to match against known-vulnerability databases.",
    overview: [
      "Headers such as Server: Apache/2.4.49 or X-Powered-By: PHP/8.1.2, and HTML generator meta tags, disclose the exact stack and version in every response. On their own they are not a vulnerability — but they let an attacker skip reconnaissance and go straight to version-matched exploits.",
      "Banner information is most dangerous combined with slow patching: the version tells the attacker precisely which CVE list to work through.",
    ],
    detection: [
      "Read the Server and X-Powered-By response headers for product and version tokens.",
      "Parse the HTML for <meta name=\"generator\"> tags and framework asset paths (e.g. /_next/, wp-content).",
      "Record each disclosed technology with its role and any visible version number.",
    ],
    remediation: [
      "Suppress version tokens: set ServerTokens Prod / server_tokens off (Apache/Nginx) and expose_php = Off.",
      "Remove X-Powered-By at the framework or proxy layer.",
      "Strip generator meta tags from templates and CMS themes.",
      "Keep patching discipline regardless — obscurity only buys time, it is not a fix.",
    ],
    sources: [
      {
        label: "OWASP WSTG — Fingerprint Web Application Framework",
        url: "https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/01-Information_Gathering/08-Fingerprint_Web_Application_Framework",
      },
      {
        label: "OWASP — HTTP Headers Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html",
      },
    ],
  },
  {
    slug: "exposed-sensitive-files",
    title: "Exposed Sensitive Files (.env / .git)",
    category: "Exposure",
    severity: "Critical",
    summary:
      "Deployment artifacts left in the web root — .env files with live credentials, .git directories with full source history — are downloadable by anyone who asks.",
    overview: [
      "A publicly reachable /.env hands attackers the application's secrets in one request: database passwords, API keys, session secrets and mail credentials. A reachable /.git/HEAD is nearly as bad — the entire repository, including its history and any secrets ever committed, can be reconstructed file by file.",
      "These files are probed automatically by bots within hours of a site going live. Exposure is usually a deployment mistake: the project directory itself was used as the web root, or a build step copied hidden files into the output.",
    ],
    detection: [
      "Request /.env and /.git/HEAD and record the HTTP status — status only; never download or store the contents.",
      "A 200 response on either path is a confirmed exposure and is rated critical.",
      "Also probe /.git/config and backup patterns (*.zip, *.sql, .bak) during a full audit.",
    ],
    remediation: [
      "Block dotfile access at the server: deny all /. paths except /.well-known/ (Nginx location, Apache <FilesMatch>, CDN rules).",
      "Move secrets out of the web root entirely — environment variables or a secrets manager, never files under public/.",
      "Rotate every credential that was in an exposed file; assume it is compromised, including values removed from git history later.",
      "Serve only the build output directory in production, not the repository checkout.",
      "Add the probe paths to uptime monitoring so regressions alert immediately.",
    ],
    sources: [
      {
        label: "OWASP WSTG — Configuration & Deployment Management Testing",
        url: "https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/02-Configuration_and_Deployment_Management_Testing/",
      },
      {
        label: "OWASP Top 10 2021 — A05 Security Misconfiguration",
        url: "https://owasp.org/Top10/2021/A05_2021-Security_Misconfiguration/",
      },
    ],
  },
  {
    slug: "owasp-security-misconfiguration",
    title: "Security Misconfiguration (OWASP A05:2021)",
    category: "OWASP",
    severity: "Medium",
    summary:
      "Default credentials, verbose errors, unnecessary features and unpatched components — the catch-all OWASP category for systems deployed without a repeatable hardening process.",
    overview: [
      "Security misconfiguration is #5 in the OWASP Top 10 2021. It covers missing hardening at any layer of the stack: default accounts left enabled, directory listing on, stack traces shown to users, unused ports and admin consoles reachable from the internet.",
      "The root cause is process, not code: configurations applied by hand, environments that drift apart, and no automated check that production still matches the hardened baseline.",
    ],
    detection: [
      "Probe common leftover surfaces: admin paths, directory listing responses, debug endpoints.",
      "Trigger an error and check whether the response leaks stack traces, SQL or file paths.",
      "Compare response headers and exposed paths against a known-good hardened baseline.",
    ],
    remediation: [
      "Define a single repeatable hardening baseline and apply it identically to every environment.",
      "Disable directory listing, sample apps, default accounts and unused HTTP methods.",
      "Return generic error pages; log detail server-side only.",
      "Automate configuration scanning in CI/CD and re-scan production on a schedule.",
      "Segment environments and remove development tooling from production images.",
    ],
    sources: [
      {
        label: "OWASP Top 10 2021 — A05 Security Misconfiguration",
        url: "https://owasp.org/Top10/2021/A05_2021-Security_Misconfiguration/",
      },
      {
        label: "OWASP WSTG — Configuration & Deployment Management Testing",
        url: "https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/02-Configuration_and_Deployment_Management_Testing/",
      },
    ],
  },
  {
    slug: "owasp-broken-access-control",
    title: "Broken Access Control (OWASP A01:2021)",
    category: "OWASP",
    severity: "Critical",
    summary:
      "The #1 OWASP risk: users acting outside their permissions — browsing to admin URLs, changing object IDs (IDOR), or calling APIs the UI never shows — because authorization is not enforced server-side.",
    overview: [
      "Broken Access Control tops the OWASP Top 10 2021: in the underlying dataset, 94% of applications tested had some form of it. Failures include forced browsing to authenticated pages, insecure direct object references (changing an ID in the URL to reach another user's data), and privilege escalation by editing role parameters.",
      "Access control only works when it is enforced on the server for every request. Checks that live in the UI, in client-side routes or in 'hidden' URLs are decoration — attackers call the endpoint directly.",
    ],
    detection: [
      "Request authenticated and admin paths without a session and record which return content instead of 401/403.",
      "Replay a low-privilege session against higher-privilege endpoints.",
      "Vary object identifiers in API URLs (IDOR) and compare responses across accounts you own.",
      "Check whether CORS and HTTP methods expose actions the UI never offers.",
    ],
    remediation: [
      "Enforce authorization server-side on every route and object access — deny by default.",
      "Use indirect object references or verify ownership of the specific record on each request, not just the session role.",
      "Never trust role or tenant identifiers supplied by the client.",
      "Log and alert on repeated authorization failures.",
      "Add automated access-control tests for each role to the CI suite; re-test after every permission change.",
    ],
    sources: [
      {
        label: "OWASP Top 10 2021 — A01 Broken Access Control",
        url: "https://owasp.org/Top10/2021/A01_2021-Broken_Access_Control/",
      },
      {
        label: "OWASP — Access Control Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/Access_Control_Cheat_Sheet.html",
      },
    ],
  },
];

export function getAdvisory(slug: string): Advisory | undefined {
  return advisories.find((a) => a.slug === slug);
}
