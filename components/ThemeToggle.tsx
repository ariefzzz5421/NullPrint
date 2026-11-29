"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label="Toggle color theme"
      title="Toggle theme"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-muted transition-colors hover:text-ink"
    >
      {mounted ? (
        isDark ? (
          <Sun size={17} />
        ) : (
          <Moon size={17} />
        )
      ) : (
        <span className="block h-[17px] w-[17px]" aria-hidden="true" />
      )}
    </button>
  );
}
