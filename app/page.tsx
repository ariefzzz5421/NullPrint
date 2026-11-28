"use client";

import { useState } from "react";
import {
  Eraser,
  FileWarning,
  ListChecks,
  Lock,
  Radar,
} from "lucide-react";
import Logo from "@/components/Logo";
import OsintAudit from "@/components/OsintAudit";
import UrlStripper from "@/components/UrlStripper";
import PrivacyChecklist from "@/components/PrivacyChecklist";
import ReportGenerator from "@/components/ReportGenerator";

const TABS = [
  { id: "audit", label: "Self-OSINT Audit", icon: Radar },
  { id: "stripper", label: "URL Tracker Stripper", icon: Eraser },
  { id: "checklist", label: "Privacy Checklist", icon: ListChecks },
  { id: "report", label: "Incident Report", icon: FileWarning },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function Home() {
  const [tab, setTab] = useState<TabId>("audit");

  return (
    <div className="grid-bg flex min-h-full flex-1 flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/70 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-4 sm:px-6">
          <Logo size={44} />
          <div className="min-w-0">
            <h1 className="font-mono text-xl font-bold tracking-tight text-zinc-50">
              Null<span className="text-emerald-400">Print</span>
            </h1>
            <p className="truncate text-xs text-zinc-400 sm:text-sm">
              Personal Digital Footprint &amp; Self-OSINT Auditor
            </p>
          </div>
          <span className="ml-auto hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-300 sm:inline-flex">
            <Lock size={12} />
            no-server · no-tracking
          </span>
        </div>
        {/* Privacy strip */}
        <div className="border-t border-emerald-500/15 bg-emerald-500/5">
          <p className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2 font-mono text-[11px] leading-relaxed text-emerald-200/90 sm:px-6 sm:text-xs">
            <Lock size={13} className="shrink-0 text-emerald-400" />
            100% client-side — data kamu tidak pernah meninggalkan browser ini.
            Tidak ada database, tidak ada analitik, tidak ada yang disimpan di
            server.
          </p>
        </div>
      </header>

      {/* Tabs */}
      <nav
        aria-label="Fitur NullPrint"
        className="sticky top-0 z-10 border-b border-zinc-800/80 bg-[#050807]/90 backdrop-blur"
      >
        <div className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 font-mono text-xs transition sm:text-sm ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                <Icon size={16} />
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {tab === "audit" && <OsintAudit />}
        {tab === "stripper" && <UrlStripper />}
        {tab === "checklist" && <PrivacyChecklist />}
        {tab === "report" && <ReportGenerator />}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800/80">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">
          <p className="text-xs leading-relaxed text-zinc-500">
            <span className="font-mono text-zinc-400">Disclaimer:</span>{" "}
            NullPrint adalah alat bantu audit mandiri (self-audit). Gunakan
            hanya untuk memeriksa dan melindungi data milikmu sendiri — jangan
            gunakan untuk mengintai, mengumpulkan, atau menyebar data pribadi
            orang lain. Hasil Google Dork bergantung pada apa yang sudah
            terindeks publik oleh mesin pencari; tidak adanya hasil bukan
            jaminan datamu tidak tersebar di tempat lain.
          </p>
          <p className="mt-2 font-mono text-[11px] text-zinc-600">
            NullPrint — leave no print.
          </p>
        </div>
      </footer>
    </div>
  );
}
