"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Menu, X } from "lucide-react";

const navLinks = [
  { name: "Platform", href: "/#features" },
  { name: "Workflow", href: "/#workflow" },
  { name: "Compare", href: "/#comparison" },
  { name: "Docs", href: "/docs" },
];

export function LandingNav() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-5">
      <div className="mx-auto flex max-w-7xl items-center justify-between rounded-2xl border border-[#1B2A4A]/10 bg-[#F8F6F2]/90 px-3 py-2.5 shadow-[0_8px_24px_-20px_rgba(27,42,74,0.5)] backdrop-blur-xl sm:rounded-full sm:px-5 sm:py-3">
        <Link href="/" className="flex min-h-10 items-center gap-2.5 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B2A4A]">
          <Image src="/logo.png" alt="TraceIQ" width={30} height={30} className="h-[30px] w-[30px] object-contain" priority />
          <span className="font-serif text-lg font-bold tracking-tight text-[#111111]">Trace<span className="text-[#1B2A4A]">IQ</span></span>
          <span className="hidden rounded-full border border-[#1B2A4A]/10 bg-white px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#6B7280] sm:inline-flex">Beta</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <Link key={link.name} href={link.href} className="rounded-full px-3.5 py-2 text-xs font-medium text-[#555E6D] transition-colors hover:bg-white hover:text-[#1B2A4A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1B2A4A]">
              {link.name}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 sm:flex">
          <Link href="/sign-in" className="inline-flex min-h-10 items-center rounded-full px-3.5 text-xs font-semibold text-[#1B2A4A] transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1B2A4A]">
            Sign in
          </Link>
          <Link href="/sign-up" className="group inline-flex min-h-10 items-center gap-2 rounded-full bg-[#1B2A4A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#14203A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B2A4A]">
            Get started <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#1B2A4A] transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1B2A4A] lg:hidden"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav id="mobile-navigation" aria-label="Mobile navigation" className="mx-3 mt-2 rounded-2xl border border-[#1B2A4A]/10 bg-[#F8F6F2] p-3 shadow-lg lg:hidden">
          <div className="flex flex-col">
            {navLinks.map((link) => (
              <Link key={link.name} href={link.href} onClick={() => setMobileMenuOpen(false)} className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#343B45] transition-colors hover:bg-white hover:text-[#1B2A4A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1B2A4A]">
                {link.name}
              </Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#1B2A4A]/10 pt-3">
              <Link href="/sign-in" onClick={() => setMobileMenuOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#1B2A4A]/15 text-xs font-semibold text-[#1B2A4A]">Sign in</Link>
              <Link href="/sign-up" onClick={() => setMobileMenuOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#1B2A4A] text-xs font-semibold text-white">Get started</Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
