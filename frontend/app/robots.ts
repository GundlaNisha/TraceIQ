import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://traceiqoffi.vercel.app").replace(/\/+$/, "");

  const publicAllowed = [
    "/",
    "/docs",
    "/docs*",
    "/contact",
    "/privacy",
    "/terms",
    "/rss.xml",
    "/sitemap.xml",
    "/sign-in",
    "/sign-up",
  ];

  const protectedDisallowed = [
    "/agent",
    "/analysis",
    "/dashboard",
    "/join",
    "/mcp",
    "/pr-drafts",
    "/pr-reviews",
    "/pull-requests",
    "/repositories",
    "/requirements",
    "/traceability",
    "/workspaces",
    "/test-auth",
    "/api/",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: publicAllowed,
        disallow: protectedDisallowed,
      },
      {
        userAgent: "Googlebot",
        allow: publicAllowed,
        disallow: protectedDisallowed,
      },
      {
        userAgent: "Googlebot-Image",
        allow: ["/", "/logo.png", "/icon.png", "/favicon.ico"],
        disallow: protectedDisallowed,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
