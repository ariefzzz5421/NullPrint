import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NullPrint — Personal Digital Footprint & Self-OSINT Auditor",
  description:
    "NullPrint membantu kamu mengaudit jejak digital pribadi secara mandiri: cek eksposur data lewat Google Dork, bersihkan tracker dari URL, perkuat privasi akun, dan susun laporan insiden. 100% client-side.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#050807] text-zinc-200">
        {children}
      </body>
    </html>
  );
}
