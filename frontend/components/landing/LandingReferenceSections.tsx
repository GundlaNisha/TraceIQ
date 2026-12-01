import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  Bot,
  Check,
  GitBranch,
  GitPullRequest,
  Layers3,
  LockKeyhole,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import { AgentChatbotVisual } from "./AgentChatbotVisual";

const signals = [
  "GitHub repositories",
  "Tree-sitter code graph",
  "Hybrid code search",
  "Jira requirements",
  "Pull request review",
  "Workspace controls",
];

const problems = [
  {
    number: "01",
    label: "CHANGE IMPACT",
    title: "A small edit can reach beyond the changed file.",
    detail:
      "A diff shows the lines that moved. TraceIQ helps reviewers inspect related symbols and downstream code paths.",
  },
  {
    number: "02",
    label: "REQUIREMENT CONTEXT",
    title: "Implementation and acceptance criteria can drift apart.",
    detail:
      "Connect workspace requirements to code and review those links alongside the change.",
  },
  {
    number: "03",
    label: "REVIEW SIGNAL",
    title: "Useful context is scattered across tools.",
    detail:
      "Bring code paths, linked requirements, pull request details, and CI status into one review workflow.",
  },
];

const stages = [
  {
    number: "01",
    label: "CONNECT",
    icon: GitBranch,
    title: "Connect a repository",
    detail: "Link a GitHub repository and the workspace context your team uses.",
  },
  {
    number: "02",
    label: "INDEX",
    icon: Layers3,
    title: "Build code context",
    detail: "Parse supported languages into symbols, relationships, and searchable code units.",
  },
  {
    number: "03",
    label: "TRACE",
    icon: Network,
    title: "Explore what a change reaches",
    detail: "Follow related code paths and inspect linked requirements for a change.",
  },
  {
    number: "04",
    label: "REVIEW",
    icon: GitPullRequest,
    title: "Bring evidence into review",
    detail: "Review findings and relevant CI context while keeping people in control.",
  },
];

const comparisons = [
  ["Change scope", "Changed files and lines", "Related symbols and code paths"],
  ["Product intent", "Look up tickets separately", "Inspect linked workspace requirements"],
  ["CI context", "Read checks as a separate signal", "Compare failures with affected paths"],
  ["Review decision", "Assemble context by hand", "Use one connected review workspace"],
];

const safeguards = [
  {
    icon: LockKeyhole,
    title: "Workspace-scoped access",
    detail: "Repository and integration access follows workspace membership and role checks.",
  },
  {
    icon: ShieldCheck,
    title: "Signed integration events",
    detail: "GitHub and Jira webhook handlers verify incoming signatures before processing.",
  },
  {
    icon: Check,
    title: "Approval stays visible",
    detail: "Actions that need approval are surfaced for a person to review before they proceed.",
  },
  {
    icon: Search,
    title: "Evidence can be inspected",
    detail: "Review the paths and linked context behind analysis instead of relying on an opaque score.",
  },
  {
    icon: LockKeyhole,
    title: "Jira credentials protected",
    detail: "Jira OAuth credentials are encrypted by the backend before persistence.",
  },
  {
    icon: Workflow,
    title: "Auditable workflows",
    detail: "Workspace and integration actions can be traced through application audit events.",
  },
];

export function LandingReferenceSections() {
  return (
    <>
      <section id="stack" aria-label="TraceIQ product signals" className="border-y border-[#1B2A4A]/10 bg-white/70">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-7 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-xs">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1B2A4A]">Connected engineering context</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">The signals behind a more informed code review.</p>
          </div>
          <ul className="flex flex-wrap gap-2.5">
            {signals.map((signal) => (
              <li key={signal} className="rounded-full border border-[#1B2A4A]/10 bg-[#F8F6F2] px-3 py-2 text-[11px] font-medium text-[#343B45]">
                {signal}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="problem" className="bg-[#1B2A4A] py-20 text-[#F8F6F2] md:py-28">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:px-6 md:grid-cols-12 md:gap-12 lg:px-8">
          <div className="md:col-span-4 md:self-start">
            <div className="md:sticky md:top-28">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300">The review dilemma</p>
              <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
                Why code changes need more context.
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300">
                A pull request is easier to assess when code relationships, product intent, and review signals can be seen together.
              </p>
              <a href="#workflow" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-emerald-300">
                Follow the workflow <ArrowDownRight className="h-4 w-4" />
              </a>
            </div>
          </div>
          <div className="space-y-4 md:col-span-8">
            {problems.map((problem) => (
              <article key={problem.number} className="grid gap-4 rounded-xl border border-white/10 bg-white/[0.045] p-5 transition-colors hover:bg-white/[0.075] sm:grid-cols-[112px_1fr] sm:gap-6 sm:p-6">
                <div>
                  <span className="block font-mono text-3xl font-semibold tracking-tight text-white/35">{problem.number}</span>
                  <span className="mt-2 block text-[10px] font-semibold tracking-[0.12em] text-emerald-300">{problem.label}</span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold leading-snug text-white sm:text-xl">{problem.title}</h3>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{problem.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="workflow" className="border-b border-[#1B2A4A]/10 bg-[#F8F6F2] py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-12 flex flex-col gap-5 border-b border-[#1B2A4A]/10 pb-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1B2A4A]">A connected workflow</p>
              <h2 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-[#111111] sm:text-4xl">From repository to review context.</h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#6B7280]">
              TraceIQ connects repository structure, requirements, and review signals around the code your team changes.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stages.map((stage, index) => {
              const Icon = stage.icon;
              return (
                <article key={stage.number} className="relative flex min-h-56 flex-col rounded-xl border border-[#1B2A4A]/10 bg-white p-5 shadow-sm transition-transform hover:-translate-y-1">
                  <div className="mb-8 flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold tracking-wide text-[#1B2A4A]">{stage.number} / {stage.label}</span>
                    <Icon className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight text-[#111111]">{stage.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">{stage.detail}</p>
                  {index < stages.length - 1 && <span aria-hidden="true" className="absolute -right-2 top-8 z-10 hidden h-3 w-3 rounded-full border-2 border-[#F8F6F2] bg-emerald-600 xl:block" />}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="architecture" className="bg-white py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1B2A4A]">A change, with context</p>
              <h2 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-[#111111] sm:text-4xl">See how the pieces work together.</h2>
            </div>
            <Link href="/docs?section=architecture" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1B2A4A] hover:underline">
              Explore the architecture <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid overflow-hidden rounded-2xl border border-[#1B2A4A]/10 bg-[#F8F6F2] lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
            {[
              { title: "Repository", label: "CODE STRUCTURE", detail: "Symbols, files, and dependency relationships." },
              { title: "Change analysis", label: "IMPACT PATHS", detail: "Related code paths and searchable context." },
              { title: "Requirements", label: "PRODUCT INTENT", detail: "Workspace requirements connected to code." },
              { title: "Review", label: "HUMAN DECISION", detail: "Pull request and CI context for reviewers." },
            ].map((item, index, all) => (
              <div key={item.title} className="contents">
                <article className="min-h-44 p-5 sm:p-6">
                  <span className="text-[10px] font-semibold tracking-[0.14em] text-[#6B7280]">{item.label}</span>
                  <h3 className="mt-4 text-lg font-semibold text-[#111111]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">{item.detail}</p>
                </article>
                {index < all.length - 1 && <div className="hidden items-center text-[#1B2A4A]/50 lg:flex" aria-hidden="true"><ArrowRight className="h-4 w-4" /></div>}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-[#6B7280]">Illustrative product flow. Available results depend on connected workspace data.</p>
        </div>
      </section>

      <section id="capabilities" className="border-y border-white/10 bg-[#1B2A4A] py-20 text-[#F8F6F2] md:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300">Review context, side by side</p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">Keep the change connected to its impact.</h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-slate-300">A practical comparison of the information each workflow brings to review.</p>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/15">
            <div className="grid grid-cols-[1fr_1fr] bg-white/[0.06] sm:grid-cols-[1fr_1fr_1fr]">
              <div className="hidden p-4 text-[10px] font-semibold uppercase tracking-wider text-slate-300 sm:block">Review question</div>
              <div className="p-4 text-[10px] font-semibold uppercase tracking-wider text-slate-300">Common diff-based review</div>
              <div className="border-l border-white/10 bg-white/[0.04] p-4 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">With TraceIQ context</div>
            </div>
            {comparisons.map(([question, typical, traceiq]) => (
              <div key={question} className="grid grid-cols-[1fr_1fr] border-t border-white/10 sm:grid-cols-[1fr_1fr_1fr]">
                <div className="col-span-2 p-4 pb-1 text-xs font-semibold text-white sm:col-span-1 sm:pb-4">{question}</div>
                <div className="p-4 pt-1 text-xs leading-relaxed text-slate-300 sm:pt-4">{typical}</div>
                <div className="border-l border-white/10 p-4 pt-1 text-xs leading-relaxed text-slate-200 sm:pt-4">{traceiq}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="agent" className="bg-[#F5F5F5] py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 grid gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1B2A4A]">Product in your workflow</p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-[#111111] sm:text-4xl">From agent questions to pull request review.</h2>
            </div>
            <p className="max-w-xl text-sm leading-relaxed text-[#6B7280]">
              Explore repository context with the AI agent, review change impact, and connect findings to your existing GitHub and Jira workflows.
            </p>
          </div>
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div className="space-y-5">
              {[
                { icon: Bot, title: "Ask about the codebase", detail: "Use repository, requirement, and pull request context in an agent conversation." },
                { icon: GitPullRequest, title: "Review the change", detail: "Inspect related paths, requirement context, and available CI signals." },
                { icon: Sparkles, title: "Keep approvals in view", detail: "See when an action needs human approval before it proceeds." },
              ].map((feature) => {
                const Icon = feature.icon;
                return <article key={feature.title} className="flex gap-4 border-b border-[#1B2A4A]/10 pb-5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1B2A4A]/10 text-[#1B2A4A]"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                  <div><h3 className="text-sm font-semibold text-[#111111]">{feature.title}</h3><p className="mt-1 text-sm leading-relaxed text-[#6B7280]">{feature.detail}</p></div>
                </article>;
              })}
              <Link href="/docs?section=ai-agent" className="inline-flex items-center gap-2 pt-1 text-sm font-semibold text-[#1B2A4A] hover:underline">
                Read about the AI agent <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#1B2A4A]/10 bg-white shadow-sm">
              <AgentChatbotVisual />
            </div>
          </div>
        </div>
      </section>

      <section id="security" className="border-t border-[#1B2A4A]/10 bg-[#F8F6F2] py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1B2A4A]">Access, evidence, and control</p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-[#111111] sm:text-4xl">Built to keep engineering decisions reviewable.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#6B7280]">TraceIQ brings analysis into the workflow while keeping workspace boundaries and human decisions visible.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {safeguards.map((item) => {
              const Icon = item.icon;
              return <article key={item.title} className="rounded-xl border border-[#1B2A4A]/10 bg-white p-5 transition-shadow hover:shadow-sm">
                <Icon className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <h3 className="mt-4 text-sm font-semibold text-[#111111]">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#6B7280]">{item.detail}</p>
              </article>;
            })}
          </div>
        </div>
      </section>

      <section id="install" className="relative overflow-hidden bg-[#1B2A4A] py-20 text-center text-white md:py-28">
        <div className="pointer-events-none absolute inset-0 opacity-10 bg-grid-pattern" aria-hidden="true" />
        <div className="relative mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300">Make the next change with context</p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">See what a change touches before it ships.</h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300">Connect your workspace and explore how code, requirements, and pull request review fit together.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/sign-up" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#1B2A4A] transition-colors hover:bg-slate-100">
              Get started <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/docs" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10">
              Read the documentation
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
