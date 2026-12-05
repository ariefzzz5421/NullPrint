"use client";

import { useState, type ReactNode } from "react";
import { FileSearch, Gauge, Network, Radar } from "lucide-react";
import WindowsTerminal from "@/components/WindowsTerminal";
import ScoreGauge from "@/components/ScoreGauge";
import TechLogo from "@/components/TechLogo";
import type {
  CrawlResult,
  DnsResult,
  HeadersResult,
  ReconResult,
  SslResult,
} from "@/lib/types";

function Card({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-[15px] font-bold tracking-tight text-ink">
        <span className="text-accent">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function EmptyHint({ text }: { text: string }) {
  return <p className="font-mono text-xs text-muted">{text}</p>;
}

function statusChip(status: number | null, exposed?: boolean) {
  if (status === null) {
    return (
      <span className="inline-flex shrink-0 rounded-full bg-negative/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-negative tabular-nums">
        failed
      </span>
    );
  }
  if (exposed) {
    return (
      <span className="inline-flex shrink-0 rounded-full bg-negative/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-negative tabular-nums">
        {status} · Exposed
      </span>
    );
  }
  const tone =
    status === 200
      ? "bg-positive/10 text-positive"
      : status < 400
        ? "bg-warning/10 text-warning"
        : "bg-muted/10 text-muted";
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${tone}`}
    >
      {status}
    </span>
  );
}

export default function ReconWorkspace() {
  const [recon, setRecon] = useState<ReconResult | null>(null);
  const [headers, setHeaders] = useState<HeadersResult | null>(null);
  const [dns, setDns] = useState<DnsResult | null>(null);
  const [, setSsl] = useState<SslResult | null>(null);
  const [, setCheck] = useState<CrawlResult | null>(null);

  const dnsRows: { type: string; value: string }[] = dns
    ? [
        ...dns.A.map((v) => ({ type: "A", value: v })),
        ...dns.AAAA.map((v) => ({ type: "AAAA", value: v })),
        ...dns.MX.map((m) => ({
          type: "MX",
          value: `${m.exchange} (priority ${m.priority})`,
        })),
        ...dns.NS.map((v) => ({ type: "NS", value: v })),
        ...dns.TXT.map((v) => ({ type: "TXT", value: v })),
        ...dns.CNAME.map((v) => ({ type: "CNAME", value: v })),
      ]
    : [];

  return (
    <div className="min-w-0">
      <div className="grid min-w-0 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <WindowsTerminal
            onRecon={setRecon}
            onHeaders={setHeaders}
            onDns={setDns}
            onSsl={setSsl}
            onCheck={setCheck}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card icon={<Gauge size={17} />} title="Security Header Score">
            <ScoreGauge
              score={headers?.score ?? null}
              grade={headers?.grade ?? null}
            />
            {headers ? (
              <p className="mt-2 text-center font-mono text-xs text-muted">
                {headers.domain} · HTTP {headers.status}
              </p>
            ) : (
              <p className="mt-2 text-center">
                <EmptyHint text="Run headers <domain> in the terminal" />
              </p>
            )}
          </Card>

          <Card icon={<Radar size={17} />} title="Detected Tech Stack">
            {recon ? (
              recon.tech.length ? (
                <ul className="flex flex-col gap-2.5">
                  {recon.tech.map((t) => (
                    <li key={t.slug} className="flex min-w-0 items-center gap-3">
                      <TechLogo slug={t.slug} name={t.name} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">
                          {t.name}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-muted">
                          {t.role}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyHint text="No recognizable stack signatures" />
              )
            ) : (
              <EmptyHint text="Run recon <domain> in the terminal" />
            )}
          </Card>
        </div>
      </div>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
        <Card icon={<Network size={17} />} title="DNS Records">
          {dns ? (
            dnsRows.length ? (
              <div className="nice-scroll w-full overflow-x-auto">
                <table className="w-full font-mono text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="pr-3 pb-2 font-medium">Type</th>
                      <th className="pb-2 font-medium">Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dnsRows.map((row, i) => (
                      <tr key={i} className="border-b border-line/60 last:border-0">
                        <td className="py-1.5 pr-3 font-semibold text-accent">
                          {row.type}
                        </td>
                        <td className="py-1.5 text-ink">{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyHint text="No records returned for this domain" />
            )
          ) : (
            <EmptyHint text="Run dns <domain> in the terminal" />
          )}
        </Card>

        <Card icon={<FileSearch size={17} />} title="Found Paths">
          {recon ? (
            <ul className="flex flex-col gap-1.5">
              {recon.paths.map((p) => (
                <li
                  key={p.path}
                  className="flex min-w-0 items-center gap-2 rounded-lg bg-paper px-2.5 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink">
                    {p.path}
                  </span>
                  {p.note && !p.exposed && (
                    <span className="hidden shrink-0 font-mono text-[11px] text-muted sm:inline">
                      {p.note}
                    </span>
                  )}
                  {statusChip(p.status, p.exposed)}
                </li>
              ))}
              <li className="flex min-w-0 items-center gap-2 px-2.5 pt-1 font-mono text-[11px] text-muted">
                <span className="min-w-0 truncate">
                  robots.txt —{" "}
                  {recon.robots.exists
                    ? `found, ${recon.robots.disallowCount} Disallow rule(s)`
                    : "not found"}
                </span>
              </li>
            </ul>
          ) : (
            <EmptyHint text="Run recon <domain> in the terminal" />
          )}
        </Card>
      </div>
    </div>
  );
}
