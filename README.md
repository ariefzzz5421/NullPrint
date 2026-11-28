# NullPrint

**Personal Digital Footprint & Self-OSINT Auditor**

NullPrint adalah aplikasi web MVP untuk membantu kamu menemukan informasi pribadi milikmu sendiri yang terekspos secara publik di internet, lalu memandumu menguncinya — sebagai pertahanan terhadap doxxing dan pelecehan online.

## Fitur

Satu halaman dashboard dengan empat tab:

1. **Self-OSINT Audit** — Masukkan nama, username, dan/atau nomor HP, lalu NullPrint menghasilkan kueri **Google Dork** siap klik: dokumen PDF publik, repositori kampus (`site:ac.id` / `site:edu`), spreadsheet & dokumen kantor, profil media sosial, pencarian pastebin, repo kode, serta varian format nomor HP (lokal, `+62`, digits-only). Dilengkapi kartu cek profil langsung (Instagram, TikTok, X, GitHub) dan panduan membaca hasil.
2. **URL Tracker Stripper** — Membersihkan parameter pelacak dari tautan: `utm_*`, `igsh`/`igshid`, `avpt`, `fbclid`, `gclid`, `si`, `spm`, dan lainnya (termasuk aturan khusus host: `s`/`t` hanya di X/Twitter, `ref`/`ref_src` hanya di host sosial). Menampilkan daftar parameter yang dibuang dan statistik panjang URL sebelum/sesudah.
3. **Privacy Hardening Checklist** — 16 langkah pengamanan tergrup (Instagram, Facebook, WhatsApp, TikTok, Umum & Perangkat) dengan alasan dan petunjuk langkahnya. Skor keamanan persentase dengan tier *Rentan → Cukup → Kuat → Terkunci Rapat*, progres per grup, tersimpan di `localStorage`.
4. **Incident Report Generator** — Form insiden (platform, jenis pelanggaran, pelaku, kronologi, bukti) yang menyusun **laporan formal Bahasa Indonesia** secara langsung, merujuk UU ITE dan UU Pelindungan Data Pribadi (UU No. 27 Tahun 2022). Bisa disalin atau diunduh sebagai `.txt`.

## Model Privasi

NullPrint berjalan **100% di sisi klien (client-side)**:

- Tidak ada backend, tidak ada database, tidak ada API route.
- Tidak ada analitik maupun pelacak.
- Data yang kamu ketik hanya hidup di state React pada browser-mu; satu-satunya penyimpanan persisten adalah checklist di `localStorage` perangkatmu sendiri.
- Satu-satunya "keluar" dari browser adalah saat kamu sendiri mengklik tautan hasil audit (Google/profil) yang kamu hasilkan.

## Menjalankan

```bash
npm install
npm run dev     # http://localhost:3000
```

Build produksi:

```bash
npm run build
npm run start
```

## Tech Stack

- [Next.js](https://nextjs.org) (App Router) + React + TypeScript
- [Tailwind CSS](https://tailwindcss.com) v4 — tema dark-mode minimalis bernuansa keamanan siber (near-black, aksen hijau terminal, tipografi monospace)
- [lucide-react](https://lucide.dev) untuk ikon

## Struktur

```
app/            # layout, halaman dashboard (tab), globals.css, icon.svg
components/
  Logo.tsx
  ui.tsx               # helper bersama (SectionTitle, CopyButton, styling input)
  OsintAudit.tsx       # Fitur 1 — Google Dork generator
  UrlStripper.tsx      # Fitur 2 — pembersih parameter pelacak
  PrivacyChecklist.tsx # Fitur 3 — checklist + skor keamanan
  ReportGenerator.tsx  # Fitur 4 — generator laporan insiden
```

## Disclaimer

NullPrint adalah alat **audit mandiri**: gunakan hanya untuk memeriksa dan melindungi data milikmu sendiri. Jangan gunakan untuk mengumpulkan atau menyebar data pribadi orang lain. Tidak adanya hasil pada kueri audit bukan jaminan bahwa datamu tidak tersebar di tempat yang tidak terindeks mesin pencari.
