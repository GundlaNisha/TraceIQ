import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://traceiqoffi.vercel.app").replace(/\/+$/, "");

  return {
    // Protected pages remain crawlable so search engines can observe their
    // noindex metadata after the auth redirect. The API is not search content.
    rules: { userAgent: "*", allow: "/", disallow: ["/api", "/api/"] },
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
