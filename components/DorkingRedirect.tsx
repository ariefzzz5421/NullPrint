"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/** The standalone Dorking page was merged into /osint — keep old links working. */
export default function DorkingRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const u = searchParams.get("u");
    router.replace(u ? `/osint?u=${encodeURIComponent(u)}` : "/osint");
  }, [router, searchParams]);

  return null;
}
