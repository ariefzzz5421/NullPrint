"use client";

import { useMemo, useState } from "react";
import { Download, FileWarning, ScrollText } from "lucide-react";
import { CopyButton, inputCls, labelCls, SectionTitle } from "./ui";

const PLATFORMS = ["Instagram", "Facebook", "TikTok", "X", "WhatsApp", "Lainnya"];
const INCIDENT_TYPES = [
  "Doxxing",
  "Pelecehan & Ancaman",
  "Peniruan Identitas",
  "Penyebaran Data Pribadi",
  "Lainnya",
];

function buildReport(f: {
  platform: string;
  incidentType: string;
  reporter: string;
  perpetrator: string;
  perpetratorPhone: string;
  incidentDate: string;
  chronology: string;
  evidence: string;
}): string {
  const today = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const evidenceLines = f.evidence
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const evidenceBlock =
    evidenceLines.length > 0
      ? evidenceLines.map((l, i) => `  ${i + 1}. ${l}`).join("\n")
      : "  —";

  const fmtDate = (iso: string) => {
    if (!iso) return "—";
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(d);
  };

  return [
    "LAPORAN INSIDEN KEAMANAN DIGITAL",
    "==================================",
    "",
    `Kepada Yth.`,
    `Tim Trust & Safety ${f.platform}`,
    `di tempat`,
    "",
    `Tanggal laporan : ${today}`,
    `Platform        : ${f.platform}`,
    "",
    "IDENTITAS PELAPOR",
    `Nama/username   : ${f.reporter.trim() || "—"}`,
    "",
    "DATA TERLAPOR",
    `Username pelaku : ${f.perpetrator.trim() || "—"}`,
    `Nomor HP pelaku : ${f.perpetratorPhone.trim() || "—"}`,
    "",
    "DETAIL INSIDEN",
    `Jenis pelanggaran : ${f.incidentType}`,
    `Tanggal kejadian  : ${fmtDate(f.incidentDate)}`,
    "",
    "KRONOLOGI",
    f.chronology.trim() || "—",
    "",
    "TAUTAN BUKTI",
    evidenceBlock,
    "",
    "PERMOHONAN",
    "Berdasarkan uraian di atas, saya memohon agar pihak platform:",
    "1. Meninjau dan menghapus (takedown) konten serta tautan bukti terlampir;",
    "2. Menindak akun terlapor sesuai Kebijakan Komunitas dan Ketentuan Layanan platform;",
    "3. Membatasi penyebaran ulang konten serupa yang memuat data pribadi saya.",
    "",
    "Perbuatan terlapor berpotensi melanggar ketentuan perlindungan data pribadi, termasuk Undang-Undang Informasi dan Transaksi Elektronik (UU ITE) serta Undang-Undang Pelindungan Data Pribadi (UU No. 27 Tahun 2022). Saya bersedia memberikan keterangan tambahan apabila diperlukan.",
    "",
    "Demikian laporan ini saya sampaikan dengan sebenar-benarnya. Atas perhatian dan tindak lanjutnya, saya ucapkan terima kasih.",
    "",
    "Hormat saya,",
    f.reporter.trim() || "(pelapor)",
  ].join("\n");
}

export default function ReportGenerator() {
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [incidentType, setIncidentType] = useState(INCIDENT_TYPES[0]);
  const [reporter, setReporter] = useState("");
  const [perpetrator, setPerpetrator] = useState("");
  const [perpetratorPhone, setPerpetratorPhone] = useState("");
  const [incidentDate, setIncidentDate] = useState("");
  const [chronology, setChronology] = useState("");
  const [evidence, setEvidence] = useState("");

  const report = useMemo(
    () =>
      buildReport({
        platform,
        incidentType,
        reporter,
        perpetrator,
        perpetratorPhone,
        incidentDate,
        chronology,
        evidence,
      }),
    [
      platform,
      incidentType,
      reporter,
      perpetrator,
      perpetratorPhone,
      incidentDate,
      chronology,
      evidence,
    ],
  );

  const download = () => {
    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-insiden-${platform.toLowerCase().replace(/\s+/g, "-")}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <SectionTitle
        icon={<FileWarning size={20} />}
        title="Incident Report Generator"
        desc="Susun laporan insiden (doxxing, pelecehan, impersonasi) menjadi teks formal yang siap ditempel ke formulir pelaporan platform atau diteruskan ke regulator. Teks dibuat langsung dari isianmu — periksa kembali sebelum mengirim."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="rep-platform">
                Platform
              </label>
              <select
                id="rep-platform"
                className={inputCls}
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="rep-type">
                Jenis insiden
              </label>
              <select
                id="rep-type"
                className={inputCls}
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
              >
                {INCIDENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="rep-reporter">
              Nama / username pelapor (opsional)
            </label>
            <input
              id="rep-reporter"
              className={inputCls}
              placeholder="cth: Budi Santoso / @budi.s"
              value={reporter}
              onChange={(e) => setReporter(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="rep-perp">
                Username pelaku
              </label>
              <input
                id="rep-perp"
                className={inputCls}
                placeholder="cth: @akun.pelaku"
                value={perpetrator}
                onChange={(e) => setPerpetrator(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="rep-perp-phone">
                Nomor HP pelaku (opsional)
              </label>
              <input
                id="rep-perp-phone"
                className={inputCls}
                placeholder="cth: 08xxxxxxxxxx"
                value={perpetratorPhone}
                onChange={(e) => setPerpetratorPhone(e.target.value)}
                autoComplete="off"
                inputMode="tel"
              />
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="rep-date">
              Tanggal kejadian
            </label>
            <input
              id="rep-date"
              type="date"
              className={inputCls}
              value={incidentDate}
              onChange={(e) => setIncidentDate(e.target.value)}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="rep-chronology">
              Kronologi
            </label>
            <textarea
              id="rep-chronology"
              className={`${inputCls} min-h-28 resize-y`}
              placeholder="Ceritakan urutannya: kapan mulai, apa yang dilakukan pelaku, dampaknya ke kamu…"
              value={chronology}
              onChange={(e) => setChronology(e.target.value)}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="rep-evidence">
              Tautan bukti (satu per baris)
            </label>
            <textarea
              id="rep-evidence"
              className={`${inputCls} min-h-20 resize-y font-mono text-xs leading-relaxed`}
              placeholder={"https://instagram.com/p/...\nhttps://x.com/.../status/..."}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              spellCheck={false}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>
            <span className="inline-flex items-center gap-1.5">
              <ScrollText size={12} />
              Pratinjau laporan
            </span>
          </label>
          <pre className="nice-scroll max-h-[560px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-300">
            {report}
          </pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={report} label="Salin laporan" />
            <button
              type="button"
              onClick={download}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
            >
              <Download size={14} />
              Unduh .txt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
