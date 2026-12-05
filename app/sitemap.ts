import type { MetadataRoute } from "next";
import { advisories } from "@/data/advisories";

const BASE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://null-print.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: `${BASE_URL}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/crawl`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/dorking`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/osint`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/advisories`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/scope`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    ...advisories.map((advisory) => ({
      url: `${BASE_URL}/advisories/${advisory.slug}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
