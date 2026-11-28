"use client";

import { useMemo, useSyncExternalStore } from "react";
import { ListChecks, RotateCcw, ShieldCheck } from "lucide-react";
import { SectionTitle } from "./ui";

type Item = {
  id: string;
  title: string;
  why: string;
  steps: string;
};

type Group = { name: string; items: Item[] };

const GROUPS: Group[] = [
  {
    name: "Instagram",
    items: [
      {
        id: "ig-contact-sync",
        title: "Matikan sinkronisasi kontak",
        why: "Sinkronisasi kontak membuat nomor HP-mu bisa dicocokkan orang lain untuk menemukan akunmu.",
        steps: "Profil → ☰ → Pusat Akun → Informasi dan izin Anda → Unggah kontak → matikan.",
      },
      {
        id: "ig-private",
        title: "Jadikan akun privat",
        why: "Akun publik membiarkan siapa pun melihat foto, pengikut, dan pola aktivitasmu.",
        steps: "Pengaturan → Privasi akun → aktifkan Akun privat.",
      },
      {
        id: "ig-similar-suggest",
        title: "Matikan saran akun serupa",
        why: "Fitur ini mempromosikan profilmu ke kontak orang lain dan memudahkanmu ditemukan.",
        steps: "Edit profil (via web) → nonaktifkan 'Tampilkan saran akun di profil'.",
      },
      {
        id: "ig-tag-mention",
        title: "Batasi tag & mention",
        why: "Tag dari akun asing bisa mengaitkanmu ke konten yang membahayakan reputasi atau lokasi.",
        steps: "Pengaturan → Tag dan sebutan → hanya 'Orang yang kamu ikuti' + setujui tag secara manual.",
      },
    ],
  },
  {
    name: "Facebook",
    items: [
      {
        id: "fb-lock-profile",
        title: "Kunci profil & batasi postingan lama",
        why: "Postingan lama yang publik bisa dipanen untuk menyusun profil hidupmu.",
        steps: "Pengaturan → Privasi → Kunci profil; lalu 'Batasi pemirsa postingan lama'.",
      },
      {
        id: "fb-hide-friends",
        title: "Sembunyikan daftar teman",
        why: "Daftar teman yang terbuka memudahkan pelaku memetakan lingkaran sosialmu untuk social engineering.",
        steps: "Pengaturan → Privasi → 'Siapa yang dapat melihat daftar teman Anda' → Hanya saya.",
      },
      {
        id: "fb-hide-phone",
        title: "Sembunyikan nomor HP dari profil",
        why: "Nomor HP yang terlihat publik adalah bahan utama doxxing dan SIM-swap.",
        steps: "Profil → Tentang → Info kontak → setel nomor HP ke 'Hanya saya' atau hapus.",
      },
    ],
  },
  {
    name: "WhatsApp",
    items: [
      {
        id: "wa-photo-contacts",
        title: "Foto profil hanya untuk kontak",
        why: "Foto profil publik bisa diambil untuk impersonasi atau pencarian gambar terbalik.",
        steps: "Setelan → Privasi → Foto profil → Kontak saya.",
      },
      {
        id: "wa-lastseen",
        title: "Batasi last seen & status online",
        why: "Pola online-mu membocorkan jam tidur, jam kerja, dan kebiasaan harianmu.",
        steps: "Setelan → Privasi → Terakhir dilihat & online → Kontak saya / Sama seperti terakhir dilihat.",
      },
      {
        id: "wa-biometric",
        title: "Aktifkan kunci biometrik aplikasi",
        why: "Melindungi isi chat bila HP berpindah tangan atau dipinjam orang.",
        steps: "Setelan → Privasi → Kunci aplikasi → aktifkan sidik jari / Face ID.",
      },
    ],
  },
  {
    name: "TikTok",
    items: [
      {
        id: "tt-private",
        title: "Jadikan akun privat",
        why: "Video publik bisa diunduh dan disebar ulang di luar kendalimu.",
        steps: "Profil → ☰ → Pengaturan dan privasi → Privasi → aktifkan Akun privat.",
      },
      {
        id: "tt-download-off",
        title: "Matikan unduhan video",
        why: "Mengurangi risiko videomu dipakai ulang untuk impersonasi atau editan menyesatkan.",
        steps: "Pengaturan dan privasi → Privasi → Unduhan → nonaktifkan.",
      },
    ],
  },
  {
    name: "Umum & Perangkat",
    items: [
      {
        id: "gen-2fa",
        title: "Aktifkan 2FA di semua akun penting",
        why: "Autentikasi dua faktor menghentikan pengambilalihan akun meski password bocor.",
        steps: "Aktifkan di email, medsos, dan perbankan — utamakan aplikasi authenticator, bukan SMS.",
      },
      {
        id: "gen-location-history",
        title: "Matikan riwayat lokasi Google",
        why: "Linimasa lokasi merekam rumah, kantor, dan rutinitasmu selama bertahun-tahun.",
        steps: "myaccount.google.com → Data & privasi → Linimasa → nonaktifkan + hapus riwayat lama.",
      },
      {
        id: "gen-connected-apps",
        title: "Audit aplikasi pihak ketiga yang terhubung",
        why: "Kuis dan aplikasi lama sering masih memegang akses ke akunmu tanpa kamu sadari.",
        steps: "Periksa 'Aplikasi dan situs web' di Google/Facebook/IG — cabut yang tidak dikenal.",
      },
      {
        id: "gen-password-manager",
        title: "Password unik via password manager",
        why: "Satu kebocoran tidak boleh membuka semua akunmu; password unik memutus rantai itu.",
        steps: "Pakai password manager (Bitwarden/dll), ganti password yang dipakai ulang satu per satu.",
      },
    ],
  },
];

const ALL_IDS = GROUPS.flatMap((g) => g.items.map((i) => i.id));
const STORAGE_KEY = "nullprint-checklist-v1";

/* --- tiny localStorage-backed external store (SSR-safe) --- */
let storeCache: string | null = null;
let storeListeners: Array<() => void> = [];

function storeSubscribe(cb: () => void) {
  storeListeners.push(cb);
  return () => {
    storeListeners = storeListeners.filter((l) => l !== cb);
  };
}

function storeSnapshot(): string {
  if (storeCache === null) {
    try {
      storeCache = localStorage.getItem(STORAGE_KEY) ?? "[]";
    } catch {
      storeCache = "[]";
    }
  }
  return storeCache;
}

function storeServerSnapshot(): string {
  return "[]";
}

function storeWrite(serialized: string) {
  storeCache = serialized;
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    /* abaikan */
  }
  storeListeners.forEach((l) => l());
}

function tier(score: number): { label: string; color: string } {
  if (score >= 90) return { label: "Terkunci Rapat", color: "text-lime-300" };
  if (score >= 70) return { label: "Kuat", color: "text-emerald-300" };
  if (score >= 40) return { label: "Cukup", color: "text-amber-300" };
  return { label: "Rentan", color: "text-red-300" };
}

export default function PrivacyChecklist() {
  const stored = useSyncExternalStore(
    storeSubscribe,
    storeSnapshot,
    storeServerSnapshot,
  );

  const checked = useMemo<Set<string>>(() => {
    try {
      const ids = (JSON.parse(stored) as string[]).filter((id) =>
        ALL_IDS.includes(id),
      );
      return new Set(ids);
    } catch {
      return new Set();
    }
  }, [stored]);

  const score = Math.round((checked.size / ALL_IDS.length) * 100);
  const t = tier(score);

  const groupProgress = useMemo(
    () =>
      GROUPS.map((g) => ({
        name: g.name,
        done: g.items.filter((i) => checked.has(i.id)).length,
        total: g.items.length,
      })),
    [checked],
  );

  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    storeWrite(JSON.stringify([...next]));
  };

  const R = 34;
  const CIRC = 2 * Math.PI * R;

  return (
    <div>
      <SectionTitle
        icon={<ListChecks size={20} />}
        title="Privacy Hardening Checklist"
        desc="Langkah-langkah konkret untuk mengunci akunmu dari doxxing dan pelecehan. Centang yang sudah kamu lakukan — skor keamananmu naik otomatis dan tersimpan di browser ini."
      />

      <div className="mb-6 flex flex-col gap-5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 sm:flex-row sm:items-center">
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90">
            <circle
              cx="42"
              cy="42"
              r={R}
              fill="none"
              stroke="#27272a"
              strokeWidth="8"
            />
            <circle
              cx="42"
              cy="42"
              r={R}
              fill="none"
              stroke="#34d399"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              strokeDashoffset={CIRC - (CIRC * score) / 100}
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center font-mono text-xl font-bold text-zinc-100">
            {score}%
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            Skor keamanan
          </p>
          <p className={`font-mono text-2xl font-semibold ${t.color}`}>
            {t.label}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {checked.size} dari {ALL_IDS.length} langkah selesai.
          </p>
          <div className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {groupProgress.map((g) => (
              <div key={g.name} className="flex items-center gap-2">
                <span className="w-28 shrink-0 truncate font-mono text-[11px] text-zinc-400">
                  {g.name}
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded bg-zinc-800">
                  <div
                    className="h-full rounded bg-emerald-400 transition-all duration-500"
                    style={{ width: `${(g.done / g.total) * 100}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] text-zinc-500">
                  {g.done}/{g.total}
                </span>
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => storeWrite("[]")}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-red-500/50 hover:text-red-300 sm:self-center"
        >
          <RotateCcw size={13} />
          Reset
        </button>
      </div>

      <div className="space-y-6">
        {GROUPS.map((group) => (
          <section key={group.name}>
            <h3 className="mb-2 flex items-center gap-2 font-mono text-sm font-semibold tracking-wide text-zinc-200">
              <ShieldCheck size={15} className="text-emerald-400" />
              {group.name}
            </h3>
            <div className="divide-y divide-zinc-800/80 rounded-xl border border-zinc-800 bg-zinc-900/40">
              {group.items.map((item) => {
                const done = checked.has(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer gap-3 p-4 transition hover:bg-zinc-900/70"
                  >
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggle(item.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-emerald-500"
                    />
                    <span className="min-w-0">
                      <span
                        className={`block text-sm font-medium ${
                          done ? "text-zinc-500 line-through" : "text-zinc-100"
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-zinc-400">
                        {item.why}
                      </span>
                      <span className="mt-1 block font-mono text-[11px] leading-relaxed text-zinc-500">
                        {item.steps}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
