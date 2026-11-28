"use client";

import { useMemo, useState } from "react";
import {
  ExternalLink,
  Fingerprint,
  Info,
  Radar,
  Search,
} from "lucide-react";
import { inputCls, labelCls, SectionTitle } from "./ui";

type AuditCard = {
  category: string;
  query: string;
  href: string;
  direct?: boolean;
};

function googleHref(query: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

/** Build phone variants: as typed, +62 international (if starts with 0), digits only. */
function phoneVariants(raw: string): string[] {
  const variants: string[] = [];
  const push = (v: string) => {
    const t = v.trim();
    if (t && !variants.includes(t)) variants.push(t);
  };
  push(raw);
  const digits = raw.replace(/\D/g, "");
  if (digits) {
    if (digits.startsWith("0")) push(`+62${digits.slice(1)}`);
    if (digits.startsWith("62")) push(`+${digits}`);
    push(digits);
  }
  return variants;
}

function buildCards(name: string, username: string, phone: string): AuditCard[] {
  const cards: AuditCard[] = [];
  const g = (category: string, query: string): AuditCard => ({
    category,
    query,
    href: googleHref(query),
  });

  if (name) {
    cards.push(g("Dokumen publik (PDF)", `"${name}" filetype:pdf`));
    cards.push(g("Repositori kampus", `"${name}" site:ac.id OR site:edu`));
    cards.push(
      g(
        "Spreadsheet & dokumen kantor",
        `"${name}" filetype:xlsx OR filetype:csv OR filetype:doc`,
      ),
    );
    cards.push(
      g(
        "Profil media sosial",
        `"${name}" (site:linkedin.com OR site:instagram.com OR site:facebook.com OR site:tiktok.com)`,
      ),
    );
    if (phone) {
      cards.push(g("Nama + nomor HP bersamaan", `"${name}" "${phone}"`));
    }
  }

  if (username) {
    cards.push(g("Username — pencarian persis", `"${username}"`));
    cards.push(
      g("Username di repo kode", `inurl:${username} (site:github.com OR site:gitlab.com)`),
    );
    cards.push(g("Username di situs paste", `"${username}" site:pastebin.com`));
    const direct: Array<[string, string]> = [
      ["Instagram", `https://www.instagram.com/${username}`],
      ["TikTok", `https://www.tiktok.com/@${username}`],
      ["X (Twitter)", `https://x.com/${username}`],
      ["GitHub", `https://github.com/${username}`],
    ];
    for (const [platform, href] of direct) {
      cards.push({
        category: `Cek profil langsung — ${platform}`,
        query: href,
        href,
        direct: true,
      });
    }
  }

  if (phone) {
    for (const variant of phoneVariants(phone)) {
      cards.push(g(`Nomor HP — "${variant}"`, `"${variant}"`));
      cards.push(
        g(`Nomor HP di Facebook — "${variant}"`, `"${variant}" site:facebook.com`),
      );
    }
  }

  return cards;
}

export default function OsintAudit() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [generated, setGenerated] = useState<AuditCard[] | null>(null);
  const [touched, setTouched] = useState(false);

  const allEmpty = !name.trim() && !username.trim() && !phone.trim();

  const previewCount = useMemo(
    () =>
      buildCards(name.trim(), username.trim().replace(/^@/, ""), phone.trim())
        .length,
    [name, username, phone],
  );

  const handleGenerate = () => {
    setTouched(true);
    if (allEmpty) {
      setGenerated(null);
      return;
    }
    setGenerated(
      buildCards(name.trim(), username.trim().replace(/^@/, ""), phone.trim()),
    );
  };

  return (
    <div>
      <SectionTitle
        icon={<Radar size={20} />}
        title="Self-OSINT Audit"
        desc="Masukkan data milikmu sendiri, lalu NullPrint menyusun kueri Google Dork untuk mengecek apakah nama, username, atau nomor HP-mu terekspos di dokumen publik, repositori kampus, atau media sosial. Semua kueri dibuat lokal di browser — tidak ada data yang dikirim ke server mana pun."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className={labelCls} htmlFor="osint-name">
            Nama lengkap
          </label>
          <input
            id="osint-name"
            className={inputCls}
            placeholder="cth: Budi Santoso"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="osint-username">
            Username
          </label>
          <input
            id="osint-username"
            className={inputCls}
            placeholder="cth: budi.santoso"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="osint-phone">
            Nomor HP
          </label>
          <input
            id="osint-phone"
            className={inputCls}
            placeholder="cth: 0812xxxxxxx"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="off"
            inputMode="tel"
          />
        </div>
      </div>

      {touched && allEmpty && (
        <p className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          <Info size={14} className="shrink-0" />
          Isi minimal satu kolom — nama, username, atau nomor HP — untuk membuat
          kueri audit.
        </p>
      )}

      <button
        type="button"
        onClick={handleGenerate}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 font-mono text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
      >
        <Search size={16} />
        Generate Audit
        {!allEmpty && (
          <span className="rounded bg-zinc-950/25 px-1.5 py-0.5 text-xs">
            {previewCount} kueri
          </span>
        )}
      </button>

      {generated && (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {generated.map((card) => (
              <div
                key={`${card.category}-${card.query}`}
                className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-4"
              >
                <span
                  className={`font-mono text-[10px] font-semibold uppercase tracking-widest ${
                    card.direct ? "text-lime-400" : "text-emerald-400"
                  }`}
                >
                  {card.category}
                </span>
                <code className="mt-2 flex-1 break-all font-mono text-xs leading-relaxed text-zinc-300">
                  {card.query}
                </code>
                <a
                  href={card.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  <ExternalLink size={13} />
                  {card.direct ? "Buka profil" : "Buka di Google"}
                </a>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
            <h3 className="flex items-center gap-2 font-mono text-sm font-semibold text-zinc-200">
              <Fingerprint size={16} className="text-emerald-400" />
              Cara membaca hasil
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-zinc-400">
              <li>
                Jika nama atau nomor HP-mu muncul di PDF/spreadsheet publik, itu
                berarti datamu bisa ditemukan siapa saja — catat URL-nya.
              </li>
              <li>
                Minta pengelola situs menghapus dokumen tersebut, atau ajukan
                penghapusan hasil pencarian ke Google bila berisi data pribadi.
              </li>
              <li>
                Lanjutkan ke tab <em>Privacy Checklist</em> untuk mengunci akun,
                dan gunakan tab <em>Incident Report</em> bila ada pihak yang
                menyalahgunakan datamu.
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
