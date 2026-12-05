"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Minus, Plus, Square, X } from "lucide-react";
import type {
  CrawlResult,
  DnsResult,
  HeadersResult,
  ReconResult,
  SslResult,
} from "@/lib/types";

type Tone = "ok" | "warn" | "bad" | "info" | "cmd" | "muted" | "plain";

interface Line {
  text: string;
  tone: Tone;
  prompt?: boolean;
}

interface Session {
  id: number;
  lines: Line[];
  history: string[];
  running: boolean;
}

interface WindowsTerminalProps {
  onRecon?: (result: ReconResult) => void;
  onHeaders?: (result: HeadersResult) => void;
  onDns?: (result: DnsResult) => void;
  onSsl?: (result: SslResult) => void;
  onCheck?: (result: CrawlResult) => void;
}

const TONE_CLASS: Record<Tone, string> = {
  ok: "text-[#34d399]",
  warn: "text-[#e3b341]",
  bad: "text-[#f26d64]",
  info: "font-semibold text-[#e8eaed]",
  cmd: "font-semibold text-[#e8eaed]",
  muted: "text-[#7a828c]",
  plain: "text-[#c9cdd2]",
};

const PROMPT = "PS nullprint> ";

function bootLines(): Line[] {
  return [
    { text: "NullPrint Terminal — attack-surface reconnaissance", tone: "info" },
    { text: "Type 'help' to list commands.", tone: "muted" },
    { text: "", tone: "plain" },
  ];
}

function helpLines(): Line[] {
  return [
    { text: "Commands", tone: "info" },
    { text: "  help              List commands and examples", tone: "plain" },
    { text: "  recon <domain>    Tech stack, CDN/WAF, HTTP status, robots.txt,", tone: "plain" },
    { text: "                    sitemap.xml and exposed-path probes", tone: "plain" },
    { text: "  headers <domain>  Audit HTTP security headers, score 0-100", tone: "plain" },
    { text: "  dns <domain>      DNS records: A, AAAA, MX, NS, TXT, CNAME", tone: "plain" },
    { text: "  ssl <domain>      Certificate issuer, subject, protocol, expiry", tone: "plain" },
    { text: "  check <url>       Crawl a site: kind, tech + versions, language,", tone: "plain" },
    { text: "                    internal pages and link profile", tone: "plain" },
    { text: "  clear             Clear the active session", tone: "plain" },
    { text: "", tone: "plain" },
    { text: "Examples", tone: "info" },
    { text: "  recon example.com", tone: "muted" },
    { text: "  headers example.com", tone: "muted" },
    { text: "  dns example.com", tone: "muted" },
    { text: "  ssl example.com", tone: "muted" },
    { text: "  check https://example.com", tone: "muted" },
  ];
}

function formatRecon(r: ReconResult): Line[] {
  const lines: Line[] = [
    { text: `Target   ${r.domain}`, tone: "info" },
    { text: `URL      ${r.url}`, tone: "plain" },
    {
      text: `HTTP     ${r.status}${r.redirected ? " (after redirects)" : ""}`,
      tone: r.status < 300 ? "ok" : r.status < 400 ? "warn" : "bad",
    },
    { text: `Server   ${r.server ?? "not disclosed"}`, tone: "plain" },
    ...(r.poweredBy
      ? [{ text: `Powered  ${r.poweredBy}`, tone: "plain" } as Line]
      : []),
    {
      text: r.cdn ? `CDN/WAF  ${r.cdn}` : "CDN/WAF  not detected",
      tone: r.cdn ? "ok" : "muted",
    },
  ];
  if (r.cookies.length) {
    lines.push({ text: `Cookies  ${r.cookies.join(", ")}`, tone: "plain" });
  }
  lines.push({ text: "", tone: "plain" });
  lines.push({ text: "Detected tech stack", tone: "info" });
  if (r.tech.length) {
    for (const t of r.tech) {
      lines.push({ text: `  ${t.name} — ${t.role}`, tone: "plain" });
    }
  } else {
    lines.push({ text: "  none detected", tone: "muted" });
  }
  lines.push({ text: "", tone: "plain" });
  lines.push({
    text: r.robots.exists
      ? `robots.txt  found — ${r.robots.disallowCount} Disallow rule(s)`
      : "robots.txt  not found",
    tone: r.robots.exists ? "ok" : "warn",
  });
  lines.push({ text: "Probed paths", tone: "info" });
  for (const p of r.paths) {
    if (p.status === null) {
      lines.push({ text: `  ${p.path}  →  probe failed`, tone: "bad" });
    } else if (p.exposed) {
      lines.push({
        text: `  ${p.path}  →  ${p.status}  EXPOSED`,
        tone: "bad",
      });
    } else {
      lines.push({
        text: `  ${p.path}  →  ${p.status}`,
        tone: p.status === 200 ? "ok" : p.status < 400 ? "warn" : "muted",
      });
    }
  }
  return lines;
}

function formatHeaders(r: HeadersResult): Line[] {
  const lines: Line[] = [
    { text: `Security headers — ${r.domain} (HTTP ${r.status})`, tone: "info" },
  ];
  for (const h of r.headers) {
    const symbol = h.status === "ok" ? "✓" : h.status === "warn" ? "!" : "✗";
    const suffix =
      h.status === "missing"
        ? "missing"
        : h.note
          ? h.note
          : h.present
            ? "present"
            : "";
    lines.push({
      text: `${symbol} ${h.name.padEnd(28)} ${h.points}/${h.maxPoints}${suffix ? `  ${suffix}` : ""}`,
      tone: h.status === "ok" ? "ok" : h.status === "warn" ? "warn" : "bad",
    });
  }
  lines.push({ text: "", tone: "plain" });
  lines.push({
    text: `Score: ${r.score}/100 (${r.grade})`,
    tone: r.score >= 85 ? "ok" : r.score >= 40 ? "warn" : "bad",
  });
  return lines;
}

function formatDns(r: DnsResult): Line[] {
  const lines: Line[] = [{ text: `DNS records — ${r.domain}`, tone: "info" }];
  const groups: { label: string; values: string[] }[] = [
    { label: "A", values: r.A },
    { label: "AAAA", values: r.AAAA },
    {
      label: "MX",
      values: r.MX.map((m) => `${m.exchange} (priority ${m.priority})`),
    },
    { label: "NS", values: r.NS },
    { label: "TXT", values: r.TXT },
    { label: "CNAME", values: r.CNAME },
  ];
  for (const g of groups) {
    if (!g.values.length) {
      lines.push({ text: `${g.label.padEnd(6)} no records`, tone: "muted" });
    } else {
      for (const v of g.values) {
        lines.push({ text: `${g.label.padEnd(6)} ${v}`, tone: "plain" });
      }
    }
  }
  return lines;
}

function formatSsl(r: SslResult): Line[] {
  const from = r.validFrom.slice(0, 10);
  const to = r.validTo.slice(0, 10);
  const expiryTone: Tone =
    r.daysRemaining < 0 ? "bad" : r.daysRemaining <= 30 ? "warn" : "ok";
  const protocolTone: Tone =
    r.protocol === "TLSv1.3" || r.protocol === "TLSv1.2" ? "ok" : "warn";
  return [
    { text: `TLS certificate — ${r.domain}`, tone: "info" },
    { text: `Issuer    ${r.issuer}`, tone: "plain" },
    { text: `Subject   ${r.subject}`, tone: "plain" },
    {
      text: `Protocol  ${r.protocol ?? "unknown"}`,
      tone: protocolTone,
    },
    { text: `Valid     ${from} → ${to}`, tone: "plain" },
    {
      text:
        r.daysRemaining < 0
          ? `Expired   ${Math.abs(r.daysRemaining)} day(s) ago`
          : `Expires   in ${r.daysRemaining} day(s)`,
      tone: expiryTone,
    },
    {
      text: `Chain     ${r.authorized ? "trusted" : "not trusted — self-signed or incomplete chain"}`,
      tone: r.authorized ? "ok" : "warn",
    },
    { text: `SHA-256   ${r.fingerprint256}…`, tone: "muted" },
  ];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCheck(r: CrawlResult): Line[] {
  const o = r.overview;
  const lines: Line[] = [
    { text: `Target   ${o.inputUrl}`, tone: "info" },
    { text: `Final    ${o.finalUrl}`, tone: "plain" },
    {
      text: `HTTP     ${o.httpStatus}`,
      tone: o.httpStatus < 300 ? "ok" : o.httpStatus < 400 ? "warn" : "bad",
    },
    { text: `Time     ${o.responseMs} ms`, tone: "plain" },
    { text: `Size     ${formatBytes(o.pageSizeBytes)}`, tone: "plain" },
  ];
  if (o.contentType) {
    lines.push({ text: `Type     ${o.contentType}`, tone: "plain" });
  }
  if (o.title) lines.push({ text: `Title    ${o.title}`, tone: "plain" });
  if (o.description) {
    lines.push({ text: `Desc     ${o.description}`, tone: "muted" });
  }
  if (o.pageLang) lines.push({ text: `Lang     ${o.pageLang}`, tone: "plain" });
  if (o.generator) {
    lines.push({ text: `Gen      ${o.generator}`, tone: "plain" });
  }
  lines.push({
    text: `Files    robots.txt ${o.hasRobots ? "found" : "missing"} · sitemap.xml ${o.hasSitemap ? "found" : "missing"}`,
    tone: "plain",
  });
  lines.push({ text: "", tone: "plain" });
  lines.push({ text: `Site kind  ${r.siteKind.kind}`, tone: "info" });
  for (const signal of r.siteKind.signals) {
    lines.push({ text: `  - ${signal}`, tone: "muted" });
  }
  lines.push({ text: "", tone: "plain" });
  lines.push({ text: "Technologies", tone: "info" });
  if (r.technologies.length) {
    let lastCategory = "";
    for (const t of r.technologies) {
      if (t.category !== lastCategory) {
        lines.push({ text: ` ${t.category}`, tone: "info" });
        lastCategory = t.category;
      }
      lines.push({
        text: `  ${t.name}${t.version ? ` ${t.version}` : ""} — ${t.evidence}`,
        tone: "plain",
      });
    }
  } else {
    lines.push({ text: "  none detected", tone: "muted" });
  }
  lines.push({ text: "", tone: "plain" });
  lines.push({ text: `Pages crawled (${r.pages.length})`, tone: "info" });
  for (const p of r.pages) {
    lines.push({
      text: `  ${p.status === null ? "failed" : p.status}  ${p.url}${p.title ? ` — ${p.title}` : ""}`,
      tone:
        p.status === null
          ? "bad"
          : p.status < 300
            ? "plain"
            : p.status < 400
              ? "warn"
              : "muted",
    });
  }
  lines.push({ text: "", tone: "plain" });
  lines.push({
    text: `Links  ${r.links.internal} internal · ${r.links.external} external`,
    tone: "info",
  });
  if (r.links.externalHosts.length) {
    lines.push({
      text: `  External hosts: ${r.links.externalHosts.join(", ")}`,
      tone: "muted",
    });
  }
  return lines;
}

const SCAN_COMMANDS = ["recon", "headers", "dns", "ssl", "check"] as const;
type ScanCommand = (typeof SCAN_COMMANDS)[number];

export default function WindowsTerminal({
  onRecon,
  onHeaders,
  onDns,
  onSsl,
  onCheck,
}: WindowsTerminalProps) {
  const [sessions, setSessions] = useState<Session[]>([
    { id: 1, lines: bootLines(), history: [], running: false },
  ]);
  const [activeId, setActiveId] = useState(1);
  const [input, setInput] = useState("");
  const [histIdx, setHistIdx] = useState(-1);
  const [focused, setFocused] = useState(false);
  const [copied, setCopied] = useState(false);
  const nextIdRef = useRef(2);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const active = sessions.find((s) => s.id === activeId) ?? sessions[0];

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [active?.lines.length, activeId]);

  const patchSession = (id: number, patch: Partial<Session>) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  };

  const appendLines = (id: number, newLines: Line[]) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, lines: [...s.lines, ...newLines] } : s,
      ),
    );
  };

  const runScan = async (sessionId: number, command: ScanCommand, domain: string) => {
    patchSession(sessionId, { running: true });
    appendLines(sessionId, [
      { text: `Running ${command} ${domain}…`, tone: "muted" },
    ]);
    try {
      const res = await fetch("/api/terminal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          command === "check"
            ? { command, target: domain }
            : { command, domain },
        ),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Request failed (${res.status})`;
        appendLines(sessionId, [{ text: `Error: ${message}`, tone: "bad" }]);
        return;
      }
      if (command === "recon") {
        const result = data as ReconResult;
        appendLines(sessionId, formatRecon(result));
        onRecon?.(result);
      } else if (command === "headers") {
        const result = data as HeadersResult;
        appendLines(sessionId, formatHeaders(result));
        onHeaders?.(result);
      } else if (command === "dns") {
        const result = data as DnsResult;
        appendLines(sessionId, formatDns(result));
        onDns?.(result);
      } else if (command === "check") {
        const result = data as CrawlResult;
        appendLines(sessionId, formatCheck(result));
        onCheck?.(result);
      } else {
        const result = data as SslResult;
        appendLines(sessionId, formatSsl(result));
        onSsl?.(result);
      }
    } catch {
      appendLines(sessionId, [
        { text: "Error: network request failed", tone: "bad" },
      ]);
    } finally {
      patchSession(sessionId, { running: false });
    }
  };

  const submit = () => {
    const session = active;
    if (!session || session.running) return;
    const raw = input;
    const trimmed = raw.trim();
    setInput("");
    setHistIdx(-1);
    if (!trimmed) return;

    setSessions((prev) =>
      prev.map((s) =>
        s.id === session.id
          ? {
              ...s,
              history:
                s.history[s.history.length - 1] === trimmed
                  ? s.history
                  : [...s.history, trimmed],
            }
          : s,
      ),
    );

    appendLines(session.id, [{ text: trimmed, tone: "cmd", prompt: true }]);

    const [cmdRaw, arg] = trimmed.split(/\s+/);
    const cmd = cmdRaw.toLowerCase();

    if (cmd === "clear") {
      patchSession(session.id, { lines: [] });
      return;
    }
    if (cmd === "help") {
      appendLines(session.id, helpLines());
      return;
    }
    if ((SCAN_COMMANDS as readonly string[]).includes(cmd)) {
      if (!arg) {
        appendLines(session.id, [
          {
            text:
              cmd === "check"
                ? "Usage: check <url> — e.g. check https://example.com"
                : `Usage: ${cmd} <domain> — e.g. ${cmd} example.com`,
            tone: "warn",
          },
        ]);
        return;
      }
      void runScan(session.id, cmd as ScanCommand, arg);
      return;
    }
    appendLines(session.id, [
      {
        text: `'${cmdRaw}' is not a recognized command. Type 'help'.`,
        tone: "bad",
      },
    ]);
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const history = active?.history ?? [];
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!history.length) return;
      const idx = histIdx === -1 ? history.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(idx);
      setInput(history[idx]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx === -1) return;
      const idx = histIdx + 1;
      if (idx >= history.length) {
        setHistIdx(-1);
        setInput("");
      } else {
        setHistIdx(idx);
        setInput(history[idx]);
      }
    }
  };

  const addSession = () => {
    if (sessions.length >= 5) return;
    const id = nextIdRef.current++;
    setSessions((prev) => [
      ...prev,
      { id, lines: bootLines(), history: [], running: false },
    ]);
    setActiveId(id);
    setInput("");
    setHistIdx(-1);
  };

  const closeSession = (id: number) => {
    if (sessions.length <= 1) return;
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (id === activeId && next.length) {
        setActiveId(next[next.length - 1].id);
      }
      return next;
    });
  };

  const copyOutput = async () => {
    if (!active) return;
    const text = active.lines
      .map((l) => (l.prompt ? `${PROMPT}${l.text}` : l.text))
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <section
      aria-label="NullPrint terminal"
      className="min-w-0 overflow-hidden rounded-xl border border-line bg-[#0b0d0f] shadow-lg"
    >
      {/* Title bar */}
      <div className="flex items-center gap-2 border-b border-[#23262b] bg-[#14161a] px-2.5 py-2">
        <div className="nice-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {sessions.map((s, i) => {
            const isActive = s.id === active?.id;
            return (
              <span
                key={s.id}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md py-1 pr-1.5 pl-2.5 font-mono text-[11px] ${
                  isActive
                    ? "bg-[#0b0d0f] text-[#e8eaed] ring-1 ring-[#23262b]"
                    : "text-[#7a828c] hover:text-[#c9cdd2]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(s.id)}
                  className="cursor-pointer"
                >
                  nullprint {i + 1}
                </button>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close session ${i + 1}`}
                    onClick={() => closeSession(s.id)}
                    className="cursor-pointer rounded p-0.5 hover:bg-[#23262b] hover:text-[#e8eaed]"
                  >
                    <X size={11} />
                  </button>
                )}
              </span>
            );
          })}
          <button
            type="button"
            onClick={addSession}
            aria-label="New session"
            className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md p-1.5 text-[#7a828c] hover:bg-[#23262b] hover:text-[#e8eaed]"
          >
            <Plus size={13} />
          </button>
        </div>

        <button
          type="button"
          onClick={copyOutput}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 font-mono text-[11px] text-[#7a828c] transition-colors hover:bg-[#23262b] hover:text-[#e8eaed]"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy Output"}
        </button>

        <span className="hidden shrink-0 items-center gap-3 pr-1 text-[#565d66] sm:inline-flex" aria-hidden="true">
          <Minus size={13} />
          <Square size={11} />
          <X size={14} />
        </span>
      </div>

      {/* Output */}
      <div
        ref={scrollRef}
        onClick={() => inputRef.current?.focus()}
        className="nice-scroll h-[380px] cursor-text overflow-y-auto px-3.5 py-3 font-mono text-[13px] leading-relaxed sm:h-[430px]"
      >
        {active?.lines.map((line, i) => (
          <p key={i} className={`whitespace-pre-wrap break-words ${TONE_CLASS[line.tone]}`}>
            {line.prompt && (
              <span className="font-semibold text-[#34d399]">{PROMPT}</span>
            )}
            {line.text || " "}
          </p>
        ))}
        {active?.running && (
          <p className="text-[#7a828c]">
            <span className="caret-blink">▋</span>
          </p>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-center gap-2 border-t border-[#23262b] px-3.5 py-2.5"
      >
        <span className="shrink-0 font-mono text-[13px] font-semibold whitespace-nowrap text-[#34d399]">
          {PROMPT}
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onInputKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={active?.running}
          placeholder={active?.running ? "Scanning…" : "recon example.com"}
          aria-label="Terminal command input"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent font-mono text-[13px] text-[#e8eaed] outline-none placeholder:text-[#565d66] disabled:opacity-60"
        />
        {focused && input === "" && !active?.running && (
          <span aria-hidden="true" className="caret-blink shrink-0 font-mono text-[13px] text-[#34d399]">
            ▋
          </span>
        )}
      </form>
    </section>
  );
}
