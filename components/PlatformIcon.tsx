"use client";

import { useState } from "react";
import { Globe } from "lucide-react";

/**
 * Brand icon with the v16 resolution pipeline: Simple Icons CDN first,
 * deterministic monogram / lucide fallback when the CDN icon is missing.
 */
export default function PlatformIcon({
  name,
  slug,
  size = 20,
}: {
  name: string;
  /** Simple Icons slug, or null for generic web entries. */
  slug: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const tile = Math.round(size * 1.7);

  if (slug && !failed) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-md"
        style={{
          width: tile,
          height: tile,
          background: "rgb(255 255 255 / 0.92)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`https://cdn.simpleicons.org/${slug}`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
          className="shrink-0"
          style={{ width: size, height: size }}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-md bg-accent-soft font-mono font-bold text-accent"
      style={{ width: tile, height: tile, fontSize: Math.round(size * 0.62) }}
    >
      {slug ? (
        name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()
      ) : (
        <Globe size={size} />
      )}
    </span>
  );
}
