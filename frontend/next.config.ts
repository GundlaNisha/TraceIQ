import type { NextConfig } from "next";

const internalApiUrl =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");

if (!internalApiUrl) {
  throw new Error("Set INTERNAL_API_URL or NEXT_PUBLIC_API_URL before building for production.");
}

const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/login",
        destination: "/sign-in",
        permanent: true,
      },
      {
        source: "/signup",
        destination: "/sign-up",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // Explicitly instruct search engines to index and follow all public pages
        source: "/((?!api|dashboard|repositories|requirements|analysis|pull-requests|pr-reviews|traceability|workspaces|join|agent|mcp|sign-in|sign-up|login|signup).*)",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
          },
        ],
      },
      {
        // Protected app routes should never be indexed or crawled
        source: "/(api|dashboard|repositories|requirements|analysis|pull-requests|pr-reviews|traceability|workspaces|join|agent|mcp|sign-in|sign-up|login|signup)/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${internalApiUrl.replace(/\/+$/, "")}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
