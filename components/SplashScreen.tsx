"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import Logo from "@/components/Logo";

const STORAGE_KEY = "nullprint-splash-seen";

export default function SplashScreen() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) !== "1") {
        setVisible(true);
        timer = window.setTimeout(() => {
          setVisible(false);
          try {
            window.sessionStorage.setItem(STORAGE_KEY, "1");
          } catch {
            /* sessionStorage unavailable */
          }
        }, 800);
      }
    } catch {
      /* sessionStorage unavailable */
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // The PIN gate never shows the splash.
  if (pathname === "/gate") {
    return null;
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="splash"
          className="fixed inset-0 z-[100] grid place-items-center bg-paper"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.3 } }}
          aria-hidden="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-3"
          >
            <Logo size={72} />
            <p className="font-display text-2xl font-extrabold tracking-tight text-ink">
              NullPrint
            </p>
            <p className="font-mono text-[11px] tracking-widest text-muted uppercase">
              attack-surface analyzer
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
