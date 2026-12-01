import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { LandingNav } from "@/components/landing/LandingNav";
import { HeroSection } from "@/components/landing/HeroSection";
import { LandingReferenceSections } from "@/components/landing/LandingReferenceSections";
import { LandingFooter } from "@/components/landing/LandingFooter";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://traceiqoffi.vercel.app").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: { absolute: "TraceIQ — AI Code Impact Analysis & PR Review" },
  description:
    "Find code change impact before merge. TraceIQ connects your code graph, requirements, pull request reviews, and AI engineering agent in one workspace.",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    title: "TraceIQ — AI Code Impact Analysis & PR Review",
    description:
      "Find code change impact before merge with repository intelligence, requirement traceability, and AI-assisted pull request reviews.",
    siteName: "TraceIQ",
    images: [{ url: "/logo.png", width: 1254, height: 1254, alt: "TraceIQ" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "TraceIQ — AI Code Impact Analysis & PR Review",
    description:
      "Find code change impact before merge with repository intelligence, requirement traceability, and AI-assisted pull request reviews.",
    images: ["/logo.png"],
  },
};

export default async function RootPage() {
  const { userId } = await auth();

  if (userId) {
    redirect("/dashboard");
  }

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "TraceIQ",
    url: siteUrl,
    logo: `${siteUrl}/logo.png`,
    sameAs: ["https://github.com/GundlaNisha/TraceIQ"],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationSchema).replace(/</g, "\\u003c"),
        }}
      />
    <div className="min-h-screen bg-[#F8F6F2] text-[#111111] flex flex-col relative selection:bg-[#1B2A4A] selection:text-[#F8F6F2]">
      {/* Subtle noise texture */}
      <div className="fixed inset-0 noise-overlay pointer-events-none z-40 opacity-30" />

      {/* Sticky Nav */}
      <LandingNav />

      <main className="flex-1 flex flex-col">
        {/* 1. Hero — headline, CTA, graph visual, quick metrics */}
        <HeroSection />

        {/* Use the supplied HTML section layouts, restyled to match TraceIQ's current theme. */}
        <LandingReferenceSections />
      </main>

      <LandingFooter />
    </div>
    </>
  );
}
