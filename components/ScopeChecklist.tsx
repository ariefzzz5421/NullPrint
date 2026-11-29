"use client";

import { useEffect, useState } from "react";
import { Check, ShieldCheck, ShieldOff } from "lucide-react";

const STORAGE_KEY = "nullprint-scope-v1";

const ITEMS = [
  "The target is a domain I own",
  "I hold written authorization from the system owner",
  "Testing stays within the agreed scope and window",
  "No destructive or DoS techniques",
  "Requests stay rate-limited and non-intrusive",
  "No access to, or storage of, other users' data",
  "Findings will be disclosed responsibly to the owner",
  "I accept legal responsibility for my testing",
] as const;

const DOES = [
  "Reads response headers and scores them against the OWASP baseline",
  "Resolves public DNS records (A, AAAA, MX, NS, TXT, CNAME)",
  "Inspects the TLS certificate and negotiated protocol",
  "Probes a fixed path list by HTTP status only — response bodies of sensitive paths are never read or stored",
];

const DOES_NOT = [
  "No brute force, fuzzing or credential testing",
  "No exploitation or payload delivery",
  "No authentication bypass attempts",
  "No scanning of private, internal or link-local addresses (blocked server-side)",
];

export default function ScopeChecklist() {
  const [checked, setChecked] = useState<boolean[]>(() =>
    ITEMS.map(() => false),
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (
          Array.isArray(parsed) &&
          parsed.length === ITEMS.length &&
          parsed.every((v) => typeof v === "boolean")
        ) {
          setChecked(parsed as boolean[]);
        }
      }
    } catch {
      /* storage unavailable */
    }
    setLoaded(true);
  }, []);

  const toggle = (index: number) => {
    setChecked((prev) => {
      const next = prev.map((v, i) => (i === index ? !v : v));
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  };

  const confirmed = checked.filter(Boolean).length;
  const allConfirmed = confirmed === ITEMS.length;

  return (
    <div className="min-w-0">
      <section className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h2 className="font-display text-base font-bold tracking-tight text-ink">
            Before you scan
          </h2>
          <span className="ml-auto font-mono text-xs text-muted tabular-nums">
            {confirmed} of {ITEMS.length} confirmed
          </span>
        </div>

        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-valuenow={confirmed}
          aria-valuemin={0}
          aria-valuemax={ITEMS.length}
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${(confirmed / ITEMS.length) * 100}%` }}
          />
        </div>

        <ul className="mt-4 flex flex-col gap-1.5">
          {ITEMS.map((item, i) => {
            const isChecked = checked[i];
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  aria-pressed={isChecked}
                  className={`flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                    isChecked
                      ? "bg-accent-soft text-ink"
                      : "bg-paper text-ink/85 hover:text-ink"
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                      isChecked
                        ? "border-accent bg-accent text-white dark:text-[#0a0b0d]"
                        : "border-line bg-card text-transparent"
                    }`}
                  >
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span className="min-w-0">{item}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <p
          className={`mt-4 flex items-center gap-2 font-mono text-xs ${
            allConfirmed ? "text-positive" : "text-muted"
          }`}
          aria-live="polite"
        >
          {allConfirmed ? <ShieldCheck size={15} /> : <ShieldOff size={15} />}
          {loaded
            ? allConfirmed
              ? "Scope confirmed — you are cleared to scan the targets above."
              : "Confirm every item before scanning a target you do not own outright."
            : "Loading checklist…"}
        </p>
      </section>

      <section className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5">
          <h2 className="font-display text-base font-bold tracking-tight text-ink">
            What the scanner does
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {DOES.map((item) => (
              <li
                key={item}
                className="flex min-w-0 gap-2.5 text-sm leading-relaxed text-ink/90"
              >
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-positive" />
                <span className="min-w-0">{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5">
          <h2 className="font-display text-base font-bold tracking-tight text-ink">
            What it does not do
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {DOES_NOT.map((item) => (
              <li
                key={item}
                className="flex min-w-0 gap-2.5 text-sm leading-relaxed text-ink/90"
              >
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-negative" />
                <span className="min-w-0">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
