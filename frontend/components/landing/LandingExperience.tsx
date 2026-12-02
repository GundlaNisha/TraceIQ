"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  CircleHelp,
  Code2,
  FileText,
  GitBranch,
  GitPullRequest,
  Layers3,
  LockKeyhole,
  Menu,
  Network,
  Workflow,
  X,
} from "lucide-react";
import styles from "./trace-stack.module.css";

const navigation = [
  { label: "Platform", href: "#features" },
  { label: "How it works", href: "#workflow" },
  { label: "Compare", href: "#comparison" },
  { label: "Integrations", href: "#integrations" },
  { label: "Docs", href: "/docs" },
];

const workflowCards = [
  {
    label: "PULL REQUEST",
    title: "Start with the change.",
    body: "A pull request gives TraceIQ the changed files and symbols to investigate.",
    href: "#impact-analysis",
    action: "See impact paths",
    icon: GitPullRequest,
  },
  {
    label: "CODE RELATIONSHIPS",
    title: "Follow the callers.",
    body: "Tree-sitter builds code relationships. TraceIQ follows direct and second-degree callers across connected repositories.",
    href: "#impact-analysis",
    action: "Explore code impact",
    icon: Network,
  },
  {
    label: "PRODUCT INTENT",
    title: "Open the requirement.",
    body: "Versioned Jira requirements and shared project documents keep the reason for a change close to the code.",
    href: "#requirements",
    action: "See requirement links",
    icon: FileText,
  },
  {
    label: "REVIEW CONTEXT",
    title: "Make the call with context.",
    body: "Reviewers can inspect impact paths, findings, and available CI signals before deciding what to merge.",
    href: "#review-context",
    action: "See review context",
    icon: Check,
  },
];

const comparisonFeatures = [
  {
    feature: "AST code graph across connected repositories",
    traceiq: true,
    sonarqube: false,
    coderabbit: false,
  },
  {
    feature: "Two-hop caller paths from changed code",
    traceiq: true,
    sonarqube: false,
    coderabbit: false,
  },
  {
    feature: "Versioned Jira requirements linked to impact paths",
    traceiq: true,
    sonarqube: false,
    coderabbit: false,
  },
  {
    feature: "Shared project documents in review context",
    traceiq: true,
    sonarqube: false,
    coderabbit: false,
  },
  {
    feature: "Available CI context alongside PR review",
    traceiq: true,
    sonarqube: false,
    coderabbit: false,
  },
  {
    feature: "Automated pull-request review or analysis",
    traceiq: true,
    sonarqube: true,
    coderabbit: true,
  },
  {
    feature: "Static code-quality and security analysis",
    traceiq: false,
    sonarqube: true,
    coderabbit: true,
  },
];

const useCases = [
  {
    title: "Shared foundations",
    body: "Understand what depends on a utility, service, or data contract before a change reaches its callers.",
    detail: "CODE → CALLERS",
  },
  {
    title: "Requirement-led work",
    body: "Keep a versioned Jira requirement and shared project documents attached to the review context they inform.",
    detail: "INTENT → IMPLEMENTATION",
  },
  {
    title: "AI-assisted delivery",
    body: "Ask the agent to investigate or summarize, with approval gates available for actions that need a person.",
    detail: "AGENT → HUMAN CONTROL",
  },
];

const faqs = [
  {
    question: "What does TraceIQ add to a pull-request review?",
    answer:
      "TraceIQ connects changed code to related symbols, direct and second-degree callers, linked Jira requirements, shared project documents, review findings, and available CI context. Reviewers can inspect the evidence behind the trace.",
  },
  {
    question: "How does the code impact graph work?",
    answer:
      "TraceIQ uses Tree-sitter to parse supported languages into symbols and dependency relationships. It follows related code paths from the changed symbols into callers across repositories linked to the project.",
  },
  {
    question: "Does TraceIQ replace static analysis or security scanning?",
    answer:
      "No. TraceIQ adds change-impact and product-context workflows around the pull request. Teams can continue using static analysis and security tools alongside it.",
  },
  {
    question: "Can an AI agent take actions without approval?",
    answer:
      "The agent supports autonomous and permission-required execution modes. In permission-required mode, actions pause for a person to approve or reject them.",
  },
];

function usePageMotion(rootRef: { current: HTMLElement | null }) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const revealItems = root.querySelectorAll<HTMLElement>("[data-trace-reveal]");
    const storyItems = root.querySelectorAll<HTMLElement>("[data-trace-stack-step]");
    const progressBar = root.querySelector<HTMLElement>("[data-trace-progress]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const updateProgress = () => {
      if (!progressBar) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progressBar.style.transform = `scaleX(${value})`;
    };

    if (reducedMotion || !("IntersectionObserver" in window)) {
      revealItems.forEach((item) => item.classList.add(styles.isVisible));
      storyItems.forEach((item) => item.classList.add(styles.isVisible));
      updateProgress();
      window.addEventListener("scroll", updateProgress, { passive: true });
      window.addEventListener("resize", updateProgress);
      return () => {
        window.removeEventListener("scroll", updateProgress);
        window.removeEventListener("resize", updateProgress);
      };
    }

    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const stagedItems = [...revealItems, ...storyItems];
    stagedItems.forEach((item) => {
      if (viewportHeight > 0 && item.getBoundingClientRect().top >= viewportHeight) {
        item.dataset.revealPending = "true";
      } else {
        item.classList.add(styles.isVisible);
      }
    });

    let frame = 0;
    const revealNearViewport = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updateProgress();
        const revealLine = window.innerHeight * 0.92;
        stagedItems.forEach((item) => {
          if (!item.hasAttribute("data-reveal-pending")) return;
          if (item.getBoundingClientRect().top > revealLine) return;
          delete item.dataset.revealPending;
          item.classList.add(styles.isVisible);
        });
      });
    };

    revealNearViewport();
    window.addEventListener("scroll", revealNearViewport, { passive: true });
    window.addEventListener("resize", revealNearViewport);

    return () => {
      window.removeEventListener("scroll", revealNearViewport);
      window.removeEventListener("resize", revealNearViewport);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [rootRef]);
}

function Brand() {
  return (
    <Link href="/" className={styles.brand} aria-label="TraceIQ home">
      <Image src="/logo.png" alt="" width={32} height={32} priority />
      <span>TraceIQ</span>
    </Link>
  );
}

function SiteNavigation() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <header className={styles.navWrap}>
      <div className={styles.nav}>
        <Brand />
        <nav className={styles.navLinks} aria-label="Main navigation">
          {navigation.map((item) => (
            <a key={item.label} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className={styles.navActions}>
          <Link className={styles.signIn} href="/sign-in">
            Sign in
          </Link>
          <Link className={styles.button} href="/sign-up">
            Get started <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <button
          className={styles.menuButton}
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {menuOpen && (
        <nav id="mobile-navigation" className={styles.mobileNav} aria-label="Mobile navigation">
          {navigation.map((item) => (
            <a key={item.label} href={item.href} onClick={() => setMenuOpen(false)}>
              {item.label}
            </a>
          ))}
          <div className={styles.mobileActions}>
            <Link href="/sign-in" onClick={() => setMenuOpen(false)}>
              Sign in
            </Link>
            <Link className={styles.button} href="/sign-up" onClick={() => setMenuOpen(false)}>
              Get started <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

function HeroStack() {
  return (
    <div className={styles.heroStack} data-trace-reveal>
      <article className={`${styles.stackCard} ${styles.heroCard}`}>
        <div className={styles.cardBar}>
          <span className={styles.cardBarMark}><Layers3 size={16} aria-hidden="true" /> TRACEIQ STACK</span>
          <span>CHANGE CONTEXT <span className={styles.liveDot} aria-hidden="true" /></span>
        </div>
        <div className={styles.heroLead}>
          <a className={styles.heroBadge} href="https://github.com/GundlaNisha/TraceIQ" target="_blank" rel="noreferrer">
            <span className={styles.heroBadgeDot} aria-hidden="true" />
            Open source · Built in public
            <ArrowUpRight size={12} aria-hidden="true" />
          </a>
          <h1 id="hero-title">Know what a change<br /><span>touches before merge.</span></h1>
          <p>Trace code impact, product requirements, and review signals in one connected view.</p>
          <div className={styles.heroActions}>
            <Link className={styles.button} href="/sign-up">
              Get started with TraceIQ <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <a className={styles.textAction} href="#workflow">
              Follow the stack <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
          <div className={styles.heroTrust} aria-label="Integration highlights">
            <span>GitHub App</span>
            <i aria-hidden="true" />
            <span>Jira OAuth 2.0</span>
            <i aria-hidden="true" />
            <span>MCP ready</span>
          </div>
        </div>
        <div className={styles.heroTrace} aria-label="Illustrative pull request linked to code paths and a Jira requirement">
          <div className={styles.traceLabel}>
            <span>ILLUSTRATIVE TRACE</span>
            <span>GITHUB · PR #284</span>
          </div>
          <svg className={styles.heroWires} viewBox="0 0 1000 136" preserveAspectRatio="none" aria-hidden="true">
            <path d="M150 68 H352 C404 68 400 32 462 32 H610 C660 32 658 68 714 68 H858" />
            <path d="M352 68 C406 68 410 106 462 106 H610 C660 106 658 68 714 68" />
            <path className={styles.heroWireActive} d="M150 68 H352 C404 68 400 32 462 32 H610 C660 32 658 68 714 68 H858" />
          </svg>
          <div className={`${styles.traceNode} ${styles.traceChange}`}>
            <GitPullRequest size={16} aria-hidden="true" />
            <span><small>CHANGE</small><b>Refund handling</b></span>
          </div>
          <div className={`${styles.traceNode} ${styles.traceCode}`}>
            <Code2 size={16} aria-hidden="true" />
            <span><small>CHANGED SYMBOL</small><b>PaymentService</b></span>
          </div>
          <div className={`${styles.traceNode} ${styles.traceCaller}`}>
            <Network size={16} aria-hidden="true" />
            <span><small>CALLER PATH</small><b>InvoiceModel</b></span>
          </div>
          <div className={`${styles.traceNode} ${styles.traceRequirement}`}>
            <FileText size={16} aria-hidden="true" />
            <span><small>JIRA · LINKED</small><b>PAY-12 · Refund flow</b></span>
          </div>
          <div className={styles.traceDepth}>DIRECT + SECOND-DEGREE CALLERS</div>
        </div>
        <div className={styles.heroFoot}>
          <span>ONE PULL REQUEST, CONNECTED CONTEXT</span>
          <a href="#workflow">Open the next card <ArrowRight size={14} aria-hidden="true" /></a>
        </div>
      </article>
      <div className={styles.peekCard} aria-hidden="true">
        <span><Check size={14} /> REVIEW CONTEXT</span>
        <b>Impact paths mapped · Requirement linked · CI context attached</b>
      </div>
    </div>
  );
}

function WorkflowStack() {
  return (
    <div className={styles.workflowSequence}>
      <aside className={styles.workflowSource} aria-label="Illustrative pull request that stays in view">
        <div className={styles.workflowSourceTop}>
          <span><GitPullRequest size={16} aria-hidden="true" /> SOURCE CHANGE</span>
          <span>ILLUSTRATIVE</span>
        </div>
        <h3>Refund handling</h3>
        <p>Pull request #284</p>
        <div className={styles.workflowSourceFile}>
          <Code2 size={17} aria-hidden="true" />
          <span><small>CHANGED FILE</small><b>PaymentService.ts</b></span>
          <span className={styles.workflowSourceDiff}>+14 −3</span>
        </div>
        <div className={styles.workflowSourceFooter}>
          <span className={styles.liveDot} aria-hidden="true" />
          This change stays in view as context opens
        </div>
      </aside>
      <div className={styles.workflowStack} aria-label="Context added to the pull request">
        {workflowCards.map(({ label, title, body, href, action, icon: Icon }, index) => (
          <article
            className={styles.workflowCard}
            data-trace-stack-step
            data-card-index={index + 1}
            key={label}
          >
            <div className={styles.workflowCardTop}>
              <span className={styles.workflowCardIcon}><Icon size={18} aria-hidden="true" /></span>
              <span className={styles.workflowCardLabel}>{label}</span>
              <span className={styles.workflowCardPosition}>{index + 1} / {workflowCards.length}</span>
            </div>
            <h3>{title}</h3>
            <p>{body}</p>
            <a href={href}>{action} <ArrowRight size={14} aria-hidden="true" /></a>
          </article>
        ))}
      </div>
    </div>
  );
}

function ImpactIllustration() {
  return (
    <div className={styles.impactIllustration} aria-label="Illustrative dependency path from a pull request to a changed symbol and its callers">
      <svg viewBox="0 0 640 226" role="img" aria-labelledby="impact-diagram-title">
        <title id="impact-diagram-title">A changed symbol connects to callers in two hops</title>
        <path className={styles.diagramPath} d="M110 112 H243 C284 112 276 54 320 54 H404 C446 54 438 112 480 112 H548" />
        <path className={styles.diagramPath} d="M243 112 C286 112 278 171 320 171 H404 C447 171 439 112 480 112" />
        <path className={styles.diagramPath} d="M320 54 V171" />
        <path className={styles.diagramActive} d="M110 112 H243 C284 112 276 54 320 54 H404 C446 54 438 112 480 112 H548" />
        {[110, 320, 480, 548].map((x) => <circle key={x} cx={x} cy={x === 320 ? 54 : 112} r="5" />)}
      </svg>
      <div className={`${styles.impactNode} ${styles.impactNodeStart}`}><span>PR #284</span><b>Refund handling</b></div>
      <div className={`${styles.impactNode} ${styles.impactNodeMain}`}><span>CHANGED SYMBOL</span><b>PaymentService</b></div>
      <div className={`${styles.impactNode} ${styles.impactNodeTop}`}><span>CALLER · 1 HOP</span><b>InvoiceModel</b></div>
      <div className={`${styles.impactNode} ${styles.impactNodeBottom}`}><span>CALLER · 2 HOPS</span><b>OrderDetail</b></div>
      <div className={`${styles.impactNode} ${styles.impactNodeEnd}`}><span>REQUIREMENT</span><b>PAY-12</b></div>
      <div className={styles.impactLegend}><span><i /> Changed path</span><span><i /> Related caller</span></div>
    </div>
  );
}

function RequirementIllustration() {
  return (
    <div className={styles.requirementIllustration} aria-label="A versioned Jira requirement linked to a changed symbol">
      <div className={styles.requirementCard}>
        <span>JIRA ISSUE · PAY-12</span>
        <b>Refund flow</b>
        <p>Full or partial refund from the order detail view.</p>
        <small>VERSION 3 <Check size={13} aria-hidden="true" /> LINKED</small>
      </div>
      <div className={styles.requirementLink} aria-hidden="true"><span /><i /><ArrowRight size={15} /></div>
      <div className={styles.requirementCode}>
        <Code2 size={18} aria-hidden="true" />
        <span><small>CHANGED SYMBOL</small><b>PaymentService</b></span>
      </div>
    </div>
  );
}

function ReviewIllustration() {
  return (
    <div className={styles.reviewIllustration} aria-label="Pull request review with impact paths and requirement context attached">
      <div className={styles.reviewBar}><GitPullRequest size={16} aria-hidden="true" /><b>PR #284</b><span>OPEN FOR REVIEW</span></div>
      <div className={styles.reviewLine}><Check size={16} aria-hidden="true" /><span><b>Impact paths mapped</b><small>Changed symbol and caller paths</small></span><ArrowUpRight size={15} aria-hidden="true" /></div>
      <div className={styles.reviewLine}><Check size={16} aria-hidden="true" /><span><b>Requirement linked</b><small>PAY-12 · Refund flow · v3</small></span><ArrowUpRight size={15} aria-hidden="true" /></div>
      <div className={styles.reviewLine}><CircleHelp size={16} aria-hidden="true" /><span><b>Available CI context</b><small>Check status stays beside the review</small></span><ArrowUpRight size={15} aria-hidden="true" /></div>
      <div className={styles.reviewFooter}><span>REVIEW EVIDENCE</span><span>THE TEAM MAKES THE CALL</span></div>
    </div>
  );
}

function RepositoryIllustration() {
  return (
    <div className={styles.repositoryIllustration} aria-label="Multiple repositories connected to one project context">
      <div className={styles.repositoryRoot}><Layers3 size={17} aria-hidden="true" /><span><small>TRACEIQ PROJECT</small><b>Billing platform</b></span></div>
      <div className={styles.repositoryBranches} aria-hidden="true"><i /><i /><i /></div>
      <div className={styles.repositoryList}>
        <span><GitBranch size={15} aria-hidden="true" /> billing-api <small>GITHUB</small></span>
        <span><GitBranch size={15} aria-hidden="true" /> checkout-web <small>GITHUB</small></span>
        <span><GitBranch size={15} aria-hidden="true" /> ledger-worker <small>GITHUB</small></span>
      </div>
      <div className={styles.repositoryDocs}>
        <span><FileText size={14} aria-hidden="true" /> Shared project documents</span>
        <small>ARCHITECTURE · API NOTES</small>
      </div>
    </div>
  );
}

function AgentIllustration() {
  return (
    <div className={styles.agentIllustration} aria-label="Agent action waiting for human approval">
      <div className={styles.agentRequest}>
        <span className={styles.agentIcon}><Bot size={17} aria-hidden="true" /></span>
        <span><small>AGENT ACTION</small><b>Post review summary</b></span>
        <span className={styles.approvalState}><LockKeyhole size={13} aria-hidden="true" /> APPROVAL</span>
      </div>
      <div className={styles.agentDecision}><span><i /> Waiting for a decision</span><b>Approve action <ArrowRight size={14} aria-hidden="true" /></b></div>
      <p>Permission-required mode pauses an action for a person to approve or reject.</p>
    </div>
  );
}

function FeatureBento() {
  return (
    <div className={styles.featureGrid}>
      <article className={`${styles.featureCard} ${styles.featureImpact}`} id="impact-analysis" data-trace-reveal>
        <div className={styles.featureText}>
          <span className={styles.featureSource}><Network size={15} aria-hidden="true" /> AST RELATIONSHIPS</span>
          <h3>Follow the changed symbol into its callers.</h3>
          <p>See direct and second-degree dependency paths across the repositories connected to a project.</p>
        </div>
        <ImpactIllustration />
        <a className={styles.cardLink} href="#workflow">How impact paths are built <ArrowRight size={14} aria-hidden="true" /></a>
      </article>

      <article className={`${styles.featureCard} ${styles.featureRequirement}`} id="requirements" data-trace-reveal>
        <div className={styles.featureText}>
          <span className={styles.featureSource}><FileText size={15} aria-hidden="true" /> PRODUCT INTENT</span>
          <h3>Keep the requirement in the stack.</h3>
          <p>Link Jira requirements to each mapped repository and follow their version history.</p>
        </div>
        <RequirementIllustration />
      </article>

      <article className={`${styles.featureCard} ${styles.featureReview}`} id="review-context" data-trace-reveal>
        <div className={styles.featureText}>
          <span className={styles.featureSource}><GitPullRequest size={15} aria-hidden="true" /> PR REVIEW</span>
          <h3>Review what changed and why.</h3>
          <p>Bring impact paths, linked requirements, shared project documents, and available CI signals beside the pull request.</p>
        </div>
        <ReviewIllustration />
      </article>

      <article className={`${styles.featureCard} ${styles.featureRepos}`} data-trace-reveal>
        <div className={styles.featureText}>
          <span className={styles.featureSource}><Layers3 size={15} aria-hidden="true" /> PROJECT CONTEXT</span>
          <h3>Connect the repositories that work together.</h3>
          <p>Group GitHub repositories into a project and share documents across their impact and review context.</p>
        </div>
        <RepositoryIllustration />
      </article>

      <article className={`${styles.featureCard} ${styles.featureAgent}`} data-trace-reveal>
        <div className={styles.featureText}>
          <span className={styles.featureSource}><Bot size={15} aria-hidden="true" /> GOVERNED AGENT</span>
          <h3>Useful autonomy. Visible control.</h3>
          <p>Investigate or summarize with an agent. Keep approval gates in view when a person needs to decide.</p>
        </div>
        <AgentIllustration />
      </article>
    </div>
  );
}

function ComparisonTable() {
  return (
    <div className={styles.comparisonScroll} role="region" aria-label="TraceIQ, SonarQube, and CodeRabbit feature comparison" tabIndex={0}>
      <table className={styles.comparisonTable}>
        <thead>
          <tr>
            <th scope="col"><span>CAPABILITY</span></th>
            <th scope="col" className={styles.traceiqColumn}><span>TRACEIQ</span></th>
            <th scope="col"><a href="https://www.sonarsource.com/products/sonarqube/" target="_blank" rel="noreferrer">SONARQUBE <ArrowUpRight size={13} aria-hidden="true" /></a></th>
            <th scope="col"><a href="https://www.coderabbit.ai/" target="_blank" rel="noreferrer">CODERABBIT <ArrowUpRight size={13} aria-hidden="true" /></a></th>
          </tr>
        </thead>
        <tbody>
          {comparisonFeatures.map((row) => (
            <tr key={row.feature}>
              <th scope="row">{row.feature}</th>
              {[row.traceiq, row.sonarqube, row.coderabbit].map((available, index) => (
                <td
                  className={index === 0 ? styles.traceiqColumn : undefined}
                  key={`${row.feature}-${index}`}
                  aria-label={`${["TraceIQ", "SonarQube", "CodeRabbit"][index]}: ${available ? "capability listed" : "no equivalent capability listed here"}`}
                >
                  {available && <Check size={17} aria-hidden="true" />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerMain}>
        <div className={styles.footerBrand}>
          <Brand />
          <p>Code impact and product context, connected around the change.</p>
          <a href="https://github.com/GundlaNisha/TraceIQ" target="_blank" rel="noreferrer">
            Open source on GitHub <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
        <div className={styles.footerColumn}>
          <h2>PRODUCT</h2>
          <a href="#impact-analysis">Code impact</a>
          <a href="#requirements">Requirement traceability</a>
          <a href="#review-context">Pull-request reviews</a>
          <a href="#comparison">Compare platforms</a>
        </div>
        <div className={styles.footerColumn}>
          <h2>DOCUMENTATION</h2>
          <Link href="/docs">Docs home</Link>
          <Link href="/docs?section=getting-started">Getting started</Link>
          <Link href="/docs?section=architecture">Architecture</Link>
          <Link href="/docs?section=mcp-server">MCP server</Link>
          <Link href="/docs?section=api-reference">API reference</Link>
        </div>
        <div className={styles.footerColumn}>
          <h2>SUPPORT & LEGAL</h2>
          <Link href="/contact">Contact support</Link>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms of use</Link>
          <a href="https://github.com/GundlaNisha/TraceIQ/issues" target="_blank" rel="noreferrer">Report an issue <ArrowUpRight size={13} aria-hidden="true" /></a>
        </div>
      </div>
      <div className={styles.footerBottom}>
        <span>© {new Date().getFullYear()} TraceIQ</span>
        <span>BUILT IN THE OPEN · GOOD ENGINEERING STARTS WITH CONTEXT.</span>
        <Link href="/sign-up">Get started <ArrowRight size={13} aria-hidden="true" /></Link>
      </div>
    </footer>
  );
}

export function LandingExperience() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  usePageMotion(rootRef);

  return (
    <div className={styles.page} ref={rootRef}>
      <div className={styles.progress} data-trace-progress aria-hidden="true" />
      <a className={styles.skip} href="#main">Skip to content</a>
      <SiteNavigation />
      <main id="main" tabIndex={-1}>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroFrame}>
            <div className={styles.heroMenu} aria-hidden="true">
              <span>STACK</span><span>CARD</span><span>EDIT</span><span>FIND</span><span>HELP</span>
              <span className={styles.heroMenuRight}>A PROJECT CONTEXT VIEW</span>
            </div>
            <HeroStack />
          </div>
          <a className={styles.scrollCue} href="#workflow">SCROLL TO OPEN THE NEXT CARD <ChevronDown size={14} aria-hidden="true" /></a>
        </section>

        <section className={styles.workflowSection} id="workflow" aria-labelledby="workflow-title">
          <div className={styles.sectionShell}>
            <div className={styles.sectionHeading} data-trace-reveal>
              <h2 id="workflow-title"><span className={styles.eyebrow}>01 — Workflow</span>A pull request opens the stack.</h2>
              <p>Each step adds a useful layer of engineering context and keeps the source change in reach.</p>
            </div>
            <WorkflowStack />
          </div>
        </section>

        <section className={styles.featuresSection} id="features" aria-labelledby="features-title">
          <div className={styles.sectionShell}>
            <div className={styles.sectionHeading} data-trace-reveal>
              <h2 id="features-title"><span className={styles.eyebrow}>02 — Platform</span>One card for each useful signal.</h2>
              <p>Inspect how code, product intent, review history, and team controls connect around a change.</p>
            </div>
            <FeatureBento />
          </div>
        </section>

        <section className={styles.fitSection} aria-labelledby="fit-title">
          <div className={styles.sectionShell}>
            <article className={styles.fitCard} data-trace-reveal>
              <div className={styles.fitLead}>
                <h2 id="fit-title"><span className={styles.eyebrow}>03 — Positioning</span>Keep your checks.<br /><span>Add the missing context.</span></h2>
                <p>TraceIQ works alongside code-quality and security tools. It connects a change to the code paths and product intent that help a reviewer understand its impact.</p>
              </div>
              <div className={styles.fitUseCases}>
                {useCases.map(({ title, body, detail }, index) => (
                  <div className={styles.fitUseCase} key={title}>
                    <span>{detail}</span>
                    <b>{title}</b>
                    <p>{body}</p>
                    <small>STACK CARD {index + 1}</small>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </section>

        <section className={styles.comparisonSection} id="comparison" aria-labelledby="comparison-title">
          <div className={styles.sectionShell}>
            <div className={styles.sectionHeading} data-trace-reveal>
              <h2 id="comparison-title"><span className={styles.eyebrow}>04 — Comparison</span>Where TraceIQ fits.</h2>
              <p>TraceIQ connects impact and product context to the review workflow.</p>
            </div>
            <p className={styles.scrollHint} aria-hidden="true">Swipe to compare <ArrowRight size={13} /></p>
            <div data-trace-reveal><ComparisonTable /></div>
            <p className={styles.comparisonNote} data-trace-reveal>
              Checks reflect capabilities listed in public product materials. Blank cells mean an equivalent capability is not listed here; product scope and plan availability vary. See <a href="https://www.sonarsource.com/products/sonarqube/" target="_blank" rel="noreferrer">SonarQube</a> and <a href="https://www.coderabbit.ai/pricing" target="_blank" rel="noreferrer">CodeRabbit</a> for current details.
            </p>
          </div>
        </section>

        <section className={styles.integrationsSection} id="integrations" aria-labelledby="integrations-title">
          <div className={styles.sectionShell}>
            <div className={styles.integrationLead} data-trace-reveal>
              <h2 id="integrations-title"><span className={styles.eyebrow}>05 — Integrations</span>Keep the tools.<br /><span>Connect the context.</span></h2>
              <p>Group repositories in a project, link Jira requirements, and use TraceIQ in the review flow your team already has.</p>
              <Link className={styles.textAction} href="/docs?section=mcp-server">Explore integrations and MCP <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            <div className={styles.integrationStack} data-trace-reveal>
              <div className={styles.integrationHeader}><span>CONNECTED SOURCES</span><span>PROJECT CONTEXT</span></div>
              <div className={styles.integrationRow}><span className={styles.integrationIcon}><GitBranch size={18} aria-hidden="true" /></span><span><b>GitHub</b><small>Repositories · pull requests · CI context</small></span><Check size={16} aria-hidden="true" /></div>
              <div className={styles.integrationRow}><span className={styles.integrationIcon}><FileText size={18} aria-hidden="true" /></span><span><b>Jira</b><small>Linked, versioned product requirements</small></span><Check size={16} aria-hidden="true" /></div>
              <div className={styles.integrationRow}><span className={styles.integrationIcon}><Workflow size={18} aria-hidden="true" /></span><span><b>MCP clients</b><small>Agent tools with workspace permissions</small></span><ArrowUpRight size={16} aria-hidden="true" /></div>
              <div className={styles.integrationFooter}><LockKeyhole size={14} aria-hidden="true" /> Workspace access and action approvals remain visible.</div>
            </div>
          </div>
        </section>

        <section className={styles.faqSection} id="faq" aria-labelledby="faq-title">
          <div className={styles.sectionShell}>
            <div className={styles.faqIntro} data-trace-reveal>
              <h2 id="faq-title"><span className={styles.eyebrow}>06 — FAQ</span>Before you open the next card.</h2>
              <p>Clear answers about impact analysis, review context, and control.</p>
            </div>
            <div className={styles.faqList} data-trace-reveal>
              {faqs.map(({ question, answer }) => (
                <details className={styles.faqItem} key={question}>
                  <summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.closingSection} id="get-started" aria-labelledby="closing-title">
          <div className={styles.sectionShell}>
            <div className={styles.closingCard} data-trace-reveal>
              <div className={styles.closingContent}>
                <h2 id="closing-title"><span className={styles.eyebrow}>07 — Get started</span>Make the next review<br />a more informed one.</h2>
                <p>Bring code impact, Jira intent, and review context together around the pull request.</p>
                <div className={styles.closingActions}>
                  <Link className={styles.button} href="/sign-up">Get started with TraceIQ <ArrowRight size={16} aria-hidden="true" /></Link>
                  <Link className={styles.textAction} href="/docs?section=getting-started">Read the quickstart <ArrowUpRight size={15} aria-hidden="true" /></Link>
                </div>
              </div>
              <div className={styles.closingPreview} aria-label="Illustrative review context stack">
                <div className={styles.closingPreviewTop}><span>PR #284 · ILLUSTRATIVE</span><GitPullRequest size={16} aria-hidden="true" /></div>
                <div className={styles.closingPreviewCard}><span>CODE IMPACT</span><b>Caller paths mapped</b><small>Direct + second degree</small></div>
                <div className={styles.closingPreviewCard}><span>PRODUCT INTENT</span><b>PAY-12 · Refund flow</b><small>Jira requirement · v3</small></div>
                <div className={styles.closingPreviewCard}><span>REVIEW CONTEXT</span><b>Evidence attached</b><small>Available CI context</small></div>
                <div className={styles.closingPreviewFooter}><span>THE TEAM MAKES THE CALL</span><Check size={15} aria-hidden="true" /></div>
              </div>
              <span className={styles.closingIndex}>END OF STACK <ArrowDown size={13} aria-hidden="true" /></span>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
