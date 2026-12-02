import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

const productLinks = [
  { label: "Code impact", href: "/#impact-analysis" },
  { label: "Workflow", href: "/#workflow" },
  { label: "Requirements", href: "/#requirements" },
  { label: "Compare platforms", href: "/#comparison" },
];

const resourceLinks = [
  { label: "Documentation", href: "/docs" },
  { label: "GitHub", href: "https://github.com/GundlaNisha/TraceIQ", external: true },
  { label: "Contact support", href: "/contact" },
];

export function LandingFooter() {
  return (
    <footer className="bg-[#16213E] text-[#F8F6F2]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 border-b border-white/12 py-12 sm:grid-cols-[1.4fr_0.6fr_0.6fr] sm:gap-10 sm:py-16">
          <div>
            <Link href="/" className="inline-flex min-h-10 items-center gap-2.5 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <Image src="/logo.png" alt="TraceIQ" width={30} height={30} className="h-[30px] w-[30px] object-contain" />
              <span className="font-serif text-lg font-bold tracking-tight text-white">TraceIQ</span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">
              Code impact, requirements, and review signals connected in one engineering workspace.
            </p>
            <a href="https://github.com/GundlaNisha/TraceIQ" target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-emerald-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Explore the project <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Product</h2>
            <ul className="mt-4 space-y-2.5">
              {productLinks.map((link) => (
                <li key={link.label}><Link href={link.href} className="text-sm text-slate-200 transition-colors hover:text-white">{link.label}</Link></li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Resources</h2>
            <ul className="mt-4 space-y-2.5">
              {resourceLinks.map((link) => (
                <li key={link.label}>
                  {link.external ? <a href={link.href} target="_blank" rel="noreferrer" className="text-sm text-slate-200 transition-colors hover:text-white">{link.label}</a> : <Link href={link.href} className="text-sm text-slate-200 transition-colors hover:text-white">{link.label}</Link>}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-3 py-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} TraceIQ · MIT License</span>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="transition-colors hover:text-white">Privacy</Link>
            <Link href="/terms" className="transition-colors hover:text-white">Terms</Link>
            <Link href="/sign-in" className="transition-colors hover:text-white">Sign in</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
