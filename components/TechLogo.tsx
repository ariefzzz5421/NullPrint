"use client";

import { useState } from "react";
import { Globe, Server, Shield, Terminal, type LucideIcon } from "lucide-react";

const FALLBACKS: Record<string, LucideIcon> = {
  cloudflare: Shield,
  vercel: Globe,
  nextdotjs: Terminal,
  react: Terminal,
  nginx: Server,
  apache: Server,
  amazonaws: Server,
  wordpress: Globe,
  laravel: Server,
};

export default function TechLogo({
  slug,
  name,
  size = 34,
}: {
  slug: string;
  name: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const Fallback = FALLBACKS[slug] ?? Terminal;

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg border border-line bg-[#f4f4f5]"
      style={{ width: size, height: size }}
      title={name}
    >
      {failed ? (
        <Fallback size={Math.round(size * 0.55)} className="text-zinc-700" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://cdn.simpleicons.org/${slug}`}
          alt={`${name} logo`}
          width={Math.round(size * 0.58)}
          height={Math.round(size * 0.58)}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
