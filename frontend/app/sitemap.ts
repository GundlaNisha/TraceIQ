import { MetadataRoute } from "next";
import { DOC_SECTIONS } from "@/lib/docs-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://traceiqoffi.vercel.app").replace(/\/+$/, "");
  return [
    {
      url: baseUrl,
    },
    {
      url: `${baseUrl}/docs`,
    },
    ...DOC_SECTIONS.filter((section) => section !== "getting-started").map((section) => ({
      url: `${baseUrl}/docs?section=${section}`,
    })),
    {
      url: `${baseUrl}/contact`,
    },
    {
      url: `${baseUrl}/privacy`,
    },
    {
      url: `${baseUrl}/terms`,
    },
  ];
}
