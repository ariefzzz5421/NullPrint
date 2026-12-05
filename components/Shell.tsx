"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ClipboardCheck,
  FileSearch,
  Globe,
  Menu,
  ScanSearch,
  ShieldAlert,
  Terminal,
  X,
} from "lucide-react";
import LockButton from "@/components/LockButton";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Recon Workspace", icon: Terminal },
      { href: "/crawl", label: "Site Crawl", icon: Globe },
      { href: "/scope", label: "Scope", icon: ClipboardCheck },
    ],
  },
  {
    label: "OSINT",
    items: [
      { href: "/dorking", label: "Dorking", icon: FileSearch },
      { href: "/osint", label: "OSINT", icon: ScanSearch },
    ],
  },
  {
    label: "Intel",
    items: [{ href: "/advisories", label: "Advisories", icon: ShieldAlert }],
  },
] as const;

function pageTitle(pathname: string): string {
  if (pathname === "/") return "Recon Workspace";
  if (pathname.startsWith("/crawl")) return "Site Crawl";
  if (pathname.startsWith("/advisories/")) return "Advisory";
  if (pathname.startsWith("/advisories")) return "Advisories";
  if (pathname.startsWith("/scope")) return "Authorization & Rules of Engagement";
  if (pathname.startsWith("/dorking")) return "Dorking";
  if (pathname.startsWith("/osint")) return "OSINT Footprint";
  return "NullPrint";
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="flex flex-col">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-4 last:mb-0">
          <p className="px-3 pb-1.5 font-mono text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            {group.label}
          </p>
          <div className="flex flex-col gap-1">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active =
                href === "/"
                  ? pathname === "/"
                  : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                    active ? "text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="shell-nav-pill"
                      className="absolute inset-0 rounded-lg bg-accent-soft ring-1 ring-accent/40"
                      transition={{ type: "spring", stiffness: 350, damping: 26 }}
                    />
                  )}
                  <Icon size={17} className="relative z-10 shrink-0" />
                  <span className="relative z-10 min-w-0 truncate font-medium">
                    {label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function SidebarFooter() {
  return (
    <div className="flex items-center gap-2 border-t border-line px-4 py-3">
      <LockButton />
      <ThemeToggle />
    </div>
  );
}

function Brand() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Logo size={40} />
      <div className="min-w-0">
        <p className="truncate font-display text-lg leading-tight font-extrabold tracking-tight text-ink">
          NullPrint
        </p>
        <p className="truncate text-xs text-muted">Attack-surface analyzer</p>
      </div>
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  // The PIN gate renders bare — no sidebar, header, or drawer.
  if (pathname === "/gate") {
    return <>{children}</>;
  }

  return (
    <div className="relative flex min-h-dvh w-full max-w-full overflow-x-clip bg-paper text-ink">
      {/* Ambient glow (GPU-only, decorative) */}
      <div
        aria-hidden="true"
        className="ambient-glow pointer-events-none fixed inset-x-0 top-0 -z-0 h-[420px]"
        style={{
          background:
            "radial-gradient(560px 260px at 18% -60px, var(--accent-soft), transparent 70%), radial-gradient(700px 300px at 85% -80px, var(--accent-soft), transparent 70%)",
        }}
      />

      {/* Desktop sidebar */}
      <aside className="sticky top-0 z-30 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-card/70 backdrop-blur lg:flex">
        <div className="border-b border-line px-4 py-4">
          <Brand />
        </div>
        <div className="min-w-0 flex-1 overflow-y-auto px-3 py-4">
          <NavList />
        </div>
        <SidebarFooter />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.button
              key="scrim"
              type="button"
              aria-label="Close menu"
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              key="drawer"
              className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-card lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", stiffness: 350, damping: 30 }}
            >
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
                <Brand />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:text-ink"
                >
                  <X size={17} />
                </button>
              </div>
              <div className="min-w-0 flex-1 overflow-y-auto px-3 py-4">
                <NavList onNavigate={() => setDrawerOpen(false)} />
              </div>
              <SidebarFooter />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-paper/85 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:text-ink lg:hidden"
            >
              <Menu size={18} />
            </button>
            <h1 className="min-w-0 truncate font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {pageTitle(pathname)}
            </h1>
            <span className="ml-auto inline-flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              <span className="hidden sm:inline">scanner ready</span>
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
