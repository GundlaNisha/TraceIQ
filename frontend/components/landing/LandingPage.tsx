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
import styles from "./landing.module.css";
import { landingFontClassName } from "./landing-fonts";

type Tone = "blue" | "azure" | "cyan" | "mint";

const navigation = [
  { label: "How it works", href: "#workflow" },
  { label: "Platform", href: "#platform" },
  { label: "MCP", href: "#mcp" },
  { label: "Compare", href: "#comparison" },
  { label: "Integrations", href: "#integrations" },
  { label: "Docs", href: "/docs" },
];

const boardRows = [
  {
    index: "01",
    label: "CHANGE",
    tone: "blue" as Tone,
    value: "PaymentService.ts",
    detail: "billing-api · pull request #284 · +14 −3",
    chip: "OPEN",
    tracePreview: "billing-api/src/PaymentService.ts#L42 · refundOrder() signature updated",
  },
  {
    index: "02",
    label: "CODE IMPACT",
    tone: "azure" as Tone,
    value: "6 callers across 3 repositories",
    detail: "InvoiceModel · OrderDetail · RefundQueue",
    chip: "2 HOPS",
    tracePreview: "PaymentService -> InvoiceModel (1 hop) -> OrderDetail & RefundQueue (2 hops)",
  },
  {
    index: "03",
    label: "REQUIREMENT",
    tone: "cyan" as Tone,
    value: "PAY-12 · Refund flow",
    detail: "Jira requirement · version 3 · linked",
    chip: "v3",
    tracePreview: "PAY-12 v3 snapshot · Partial & full refunds route through RefundQueue",
  },
  {
    index: "04",
    label: "REVIEW",
    tone: "mint" as Tone,
    value: "2 findings · CI context available",
    detail: "Evidence attached to the pull request",
    chip: "READY",
    tracePreview: "Missing zero-amount refund guard · Review findings & CI check context attached",
  },
];

const workflowSteps = [
  {
    label: "CHANGE",
    tone: "blue" as Tone,
    title: "Start where the work starts.",
    body: "TraceIQ reads the pull request itself: changed files, changed symbols, and the diff a reviewer is about to face. No manual mapping, no pasted file list.",
    detail: "Pull request #284 · PaymentService.ts",
  },
  {
    label: "IMPACT",
    tone: "azure" as Tone,
    title: "Follow the callers.",
    body: "The code graph is built from Tree-sitter symbols and dependency edges. TraceIQ follows direct and second-degree callers across every repository in the project, so hidden dependencies surface before merge.",
    detail: "Direct + second-degree callers · 3 repositories",
  },
  {
    label: "INTENT",
    tone: "cyan" as Tone,
    title: "Open the requirement.",
    body: "Linked Jira requirements arrive as versioned snapshots, with shared project documents that preserve intent long after the sprint ends.",
    detail: "PAY-12 · version 3 · linked at review time",
  },
  {
    label: "REVIEW",
    tone: "mint" as Tone,
    title: "Decide with the evidence.",
    body: "Impact paths, requirement intent, review findings, and available CI context sit beside the pull request. Agents and approvals stay with a person when a decision needs one.",
    detail: "Findings · CI signals · approval gates",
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

const mcpCalls = [
  {
    tool: "list_workspace_traceability",
    meta: "READ · VIEWER+",
    outcome: "ALLOWED",
    tone: "mint" as Tone,
  },
  {
    tool: "trigger_impact_analysis",
    meta: "WRITE · MEMBER+",
    outcome: "JOB QUEUED",
    tone: "azure" as Tone,
  },
  {
    tool: "delete_requirement",
    meta: "ADMIN · ADMIN+ · DESTRUCTIVE",
    outcome: "APPROVAL · 300S",
    tone: "cyan" as Tone,
  },
  {
    tool: "post_jira_comment",
    meta: "EXTERNAL · MEMBER+",
    outcome: "APPROVAL · 300S",
    tone: "cyan" as Tone,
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

function useLandingMotion(
  rootRef: { current: HTMLElement | null },
  setActiveStep: (index: number) => void,
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setActiveStep(workflowSteps.length - 1);
      return;
    }

    let cancelled = false;
    let context: { revert: () => void } | undefined;
    let refresh = () => {};

    const run = async () => {
      const gsapModule = await import("gsap");
      const scrollTriggerModule = await import("gsap/ScrollTrigger");
      if (cancelled) return;

      const gsap = gsapModule.gsap;
      const ScrollTrigger = scrollTriggerModule.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);

      context = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((element) => {
          gsap.from(element, {
            y: 28,
            opacity: 0,
            duration: 0.78,
            ease: "power3.out",
            scrollTrigger: { trigger: element, start: "top 88%", once: true },
          });
        });

        gsap.utils.toArray<HTMLElement>("[data-seam]").forEach((element) => {
          gsap.from(element, {
            scaleX: 0,
            transformOrigin: "0% 50%",
            duration: 1.0,
            ease: "power3.out",
            scrollTrigger: { trigger: element, start: "top 96%", once: true },
          });
        });

        const hero = root.querySelector<HTMLElement>("[data-hero]");
        const heroDistance = () => hero?.offsetHeight ?? window.innerHeight;
        gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((layer) => {
          const speed = Number(layer.dataset.parallax ?? "0");
          gsap.fromTo(
            layer,
            { y: 0 },
            {
              y: () => heroDistance() * speed,
              ease: "none",
              scrollTrigger: {
                trigger: hero ?? layer,
                start: "top top",
                end: "bottom top",
                scrub: 0.4,
                invalidateOnRefresh: true,
              },
            },
          );
        });

        gsap.utils.toArray<HTMLElement>("[data-step]").forEach((step, index) => {
          ScrollTrigger.create({
            trigger: step,
            start: "top 62%",
            end: "bottom 62%",
            onEnter: () => setActiveStep(index),
            onEnterBack: () => setActiveStep(index),
          });
        });

        const flowLines = root.querySelectorAll("[data-flow]");
        if (flowLines.length) {
          gsap.from(flowLines, {
            strokeDashoffset: 220,
            duration: 1.8,
            ease: "power2.out",
            repeat: -1,
            repeatDelay: 1.6,
            stagger: 0.35,
            scrollTrigger: { trigger: "[data-impact-panel]", start: "top 85%" },
          });
        }

        gsap.from("[data-step-line]", {
          scaleY: 0,
          transformOrigin: "50% 0%",
          duration: 0.7,
          ease: "power3.out",
          stagger: 0.12,
          scrollTrigger: { trigger: "[data-workflow-grid]", start: "top 70%", once: true },
        });

        refresh = () => ScrollTrigger.refresh();
        window.addEventListener("load", refresh);
      }, root);

      ScrollTrigger.refresh();
    };

    void run();

    return () => {
      cancelled = true;
      window.removeEventListener("load", refresh);
      context?.revert();
    };
  }, [rootRef, setActiveStep]);
}

function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" className={`${styles.brand} ${className ?? ""}`} aria-label="TraceIQ home">
      <Image src="/logo.png" alt="" width={34} height={34} className={styles.brandMark} priority />
      <span className={styles.brandWord}>
        Trace<span>IQ</span>
      </span>
    </Link>
  );
}

function SiteNavigation() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHref, setActiveHref] = useState("");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const targets = navigation
      .filter((item) => item.href.startsWith("#"))
      .map((item) => document.querySelector<HTMLElement>(item.href))
      .filter((target): target is HTMLElement => target !== null);
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const current = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (current) setActiveHref(`#${current.target.id}`);
      },
      { rootMargin: "-42% 0px -50% 0px", threshold: [0, 0.2, 0.6] },
    );

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <header
      className={`${styles.navWrap} ${scrolled ? styles.navScrolled : ""} ${
        menuOpen ? styles.navMenuOpen : ""
      }`}
    >
      <div className={styles.navDock}>
        <div className={styles.navPill}>
          <Brand />
          <nav className={styles.navLinks} aria-label="Main navigation">
            {navigation.map((item) => {
              const isActive = activeHref === item.href;
              return (
                <a
                  key={item.label}
                  href={item.href}
                  className={isActive ? styles.navLinkActive : undefined}
                  aria-current={isActive ? "location" : undefined}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
          <div className={styles.navActions}>
            <Link className={styles.navCta} href="/sign-up">
              Get started
              <span className={styles.navCtaIcon} aria-hidden="true">
                <ArrowRight size={13} />
              </span>
            </Link>
            <button
              className={styles.menuButton}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div className={styles.navScrim} aria-hidden="true" onClick={() => setMenuOpen(false)} />
        ) : null}

        {menuOpen ? (
          <nav id="mobile-navigation" className={styles.mobileNav} aria-label="Mobile navigation">
            {navigation.map((item) => (
              <a key={item.label} href={item.href} onClick={() => setMenuOpen(false)}>
                <span>{item.label}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </a>
            ))}
            <div className={styles.mobileActions}>
              <Link href="/sign-up" onClick={() => setMenuOpen(false)}>
                Get started
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </nav>
        ) : null}
      </div>
    </header>
  );
}

function ChangeBoard() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selectedRow = boardRows[selectedIndex] ?? boardRows[0];

  return (
    <div className={styles.board} aria-label="Interactive trace preview for pull request 284">
      <div className={styles.boardHead}>
        <span className={styles.boardId}>
          <GitPullRequest size={15} aria-hidden="true" />
          TRACE / PR–284
        </span>
        <span className={styles.boardLabel}>billing-api</span>
        <span className={styles.boardLive}>
          <i aria-hidden="true" />
          LINKED
        </span>
      </div>
      <div className={styles.boardRows}>
        <span className={styles.boardRail} aria-hidden="true">
          <i />
        </span>
        {boardRows.map((row, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <button
              type="button"
              onClick={() => setSelectedIndex(idx)}
              aria-pressed={isSelected}
              style={{ animationDelay: `${190 + idx * 70}ms` }}
              className={`${styles.boardRow} ${styles.boardRowEnter} ${styles[row.tone]} ${
                isSelected ? styles.boardRowSelected : ""
              }`}
              key={row.label}
            >
              <span className={styles.boardIndex}>{row.index}</span>
              <span className={styles.boardRowLabel}>{row.label}</span>
              <span className={styles.boardRowValue}>
                <b>{row.value}</b>
                <small>{row.detail}</small>
              </span>
              <span className={styles.boardChip}>{row.chip}</span>
            </button>
          );
        })}
      </div>
      <div className={styles.boardFoot}>
        <span className={styles.boardInspect} key={selectedRow.label}>
          <span className={styles.boardInspectDot} aria-hidden="true" />
          <span>{selectedRow.tracePreview}</span>
        </span>
        <a href="#workflow">
          Follow workflow
          <ArrowDown size={14} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

function ImpactPanel() {
  const [hopDepth, setHopDepth] = useState<1 | 2>(2);

  return (
    <div
      className={styles.panel}
      data-impact-panel
      aria-label="Interactive caller path from a changed symbol to first-hop and second-hop callers"
    >
      <div className={styles.panelHead}>
        <span>
          <Network size={15} aria-hidden="true" />
          IMPACT PATH
        </span>
        <div className={styles.hopSwitch} role="group" aria-label="Hop depth">
          {([1, 2] as const).map((hop) => (
            <button
              key={hop}
              type="button"
              aria-pressed={hopDepth === hop}
              onClick={() => setHopDepth(hop)}
              className={hopDepth === hop ? styles.hopSwitchActive : undefined}
            >
              {hop}-HOP
            </button>
          ))}
        </div>
      </div>
      <div className={styles.impactBody}>
        <svg className={styles.impactWires} viewBox="0 0 640 260" preserveAspectRatio="none" aria-hidden="true">
          <path d="M136 130 H282 C324 130 318 42 350 42" />
          <path
            d="M282 130 C324 130 318 192 350 192"
            style={{ opacity: hopDepth === 2 ? 1 : 0.18, transition: "opacity 240ms ease" }}
          />
          <path
            className={styles.impactFlow}
            data-flow
            pathLength="220"
            d="M136 130 H282 C324 130 318 42 350 42"
          />
          <path
            className={styles.impactFlow}
            data-flow
            pathLength="220"
            d="M136 130 H282 C324 130 318 192 350 192"
            style={{ opacity: hopDepth === 2 ? 1 : 0.15, transition: "opacity 240ms ease" }}
          />
        </svg>
        <div className={`${styles.impactNode} ${styles.impactChange}`}>
          <span>CHANGED SYMBOL</span>
          <b>PaymentService</b>
          <small>billing-api</small>
        </div>
        <div className={`${styles.impactNode} ${styles.impactHop}`}>
          <span>CALLER · 1 HOP</span>
          <b>InvoiceModel</b>
          <small>checkout-web</small>
        </div>
        <div
          className={`${styles.impactNode} ${styles.impactFar}`}
          style={{
            opacity: hopDepth === 2 ? 1 : 0.28,
            transform: hopDepth === 2 ? "scale(1)" : "scale(0.96)",
            transition: "opacity 240ms ease, transform 240ms ease",
          }}
        >
          <span>CALLER · 2 HOPS</span>
          <b>OrderDetail</b>
          <small>checkout-web</small>
        </div>
        <div
          className={`${styles.impactNode} ${styles.impactQueue}`}
          style={{
            opacity: hopDepth === 2 ? 1 : 0.28,
            transform: hopDepth === 2 ? "scale(1)" : "scale(0.96)",
            transition: "opacity 240ms ease, transform 240ms ease",
          }}
        >
          <span>2 HOPS</span>
          <b>RefundQueue</b>
          <small>ledger-worker</small>
        </div>
      </div>
      <div className={styles.panelFoot}>
        <span>
          <i className={styles.legendDot} aria-hidden="true" />{" "}
          {hopDepth === 2 ? "Direct + second-degree callers" : "Direct callers only"}
        </span>
        <span>{hopDepth === 2 ? "3 repositories" : "2 repositories"}</span>
      </div>
    </div>
  );
}

const requirementVersions = [
  { version: "v1", title: "Initial refund request", desc: "Full refund from the order detail view.", status: "superseded" },
  { version: "v2", title: "Partial refund accepted", desc: "Support partial refund amounts with ledger entry.", status: "superseded" },
  { version: "v3", title: "Refund queue handoff", desc: "Full or partial refund routed through RefundQueue.", status: "current · linked" },
];

function RequirementPanel() {
  const [activeVer, setActiveVer] = useState("v3");
  const current = requirementVersions.find((v) => v.version === activeVer) ?? requirementVersions[2];

  return (
    <div className={styles.panel} aria-label="Interactive versioned Jira requirement linked to a change">
      <div className={styles.panelHead}>
        <span>
          <FileText size={15} aria-hidden="true" />
          JIRA · PAY-12
        </span>
        <span className={styles.panelTag}>{current.version.toUpperCase()} SNAPSHOT</span>
      </div>
      <div className={styles.requirementBody}>
        <h4>Refund flow</h4>
        <p className={styles.requirementDesc} key={activeVer}>
          {current.desc}
        </p>
        <div className={styles.versionList}>
          {requirementVersions.map((item) => {
            const isActive = item.version === activeVer;
            return (
              <button
                key={item.version}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveVer(item.version)}
                className={`${styles.versionRow} ${isActive ? styles.versionActive : ""}`}
              >
                <span>{item.version}</span>
                <b>{item.title}</b>
                <small>{item.status}</small>
              </button>
            );
          })}
        </div>
      </div>
      <div className={styles.panelFoot}>
        <span>
          <LockKeyhole size={13} aria-hidden="true" /> Version held at review time
        </span>
        <span>PaymentService</span>
      </div>
    </div>
  );
}

function ReviewPanel() {
  return (
    <div
      className={styles.panel}
      role="img"
      aria-label="Illustrative pull request review with impact paths, requirement intent, a finding, and CI context"
    >
      <div className={styles.panelHead}>
        <span>
          <GitPullRequest size={15} aria-hidden="true" />
          PR #284
        </span>
        <span className={styles.panelTag}>2 FINDINGS</span>
      </div>
      <div className={styles.reviewBody}>
        <div className={styles.reviewRow}>
          <span className={styles.reviewCheck}>
            <Check size={14} aria-hidden="true" />
          </span>
          <span>
            <b>Impact paths mapped</b>
            <small>Changed symbol and two-hop callers</small>
          </span>
          <em>CONTEXT</em>
        </div>
        <div className={styles.reviewRow}>
          <span className={styles.reviewCheck}>
            <Check size={14} aria-hidden="true" />
          </span>
          <span>
            <b>Requirement linked</b>
            <small>PAY-12 · Refund flow · v3</small>
          </span>
          <em>INTENT</em>
        </div>
        <div className={styles.reviewRow}>
          <span className={styles.reviewFinding}>
            <Code2 size={14} aria-hidden="true" />
          </span>
          <span>
            <b>Finding · partial refund branch</b>
            <small>Missing guard for a zero-value refund</small>
          </span>
          <em>SUGGESTION</em>
        </div>
        <div className={`${styles.reviewRow} ${styles.reviewRowQuiet}`}>
          <span className={styles.reviewCi}>
            <Workflow size={14} aria-hidden="true" />
          </span>
          <span>
            <b>Available CI context</b>
            <small>Check status stays beside the review</small>
          </span>
          <em>CI</em>
        </div>
      </div>
      <div className={styles.panelFoot}>
        <span>Review evidence, not a verdict</span>
        <span>The team makes the call</span>
      </div>
    </div>
  );
}

function AgentPanel() {
  const [mode, setMode] = useState<"autonomous" | "permission">("permission");
  const [decision, setDecision] = useState<"paused" | "approved" | "rejected">("paused");

  return (
    <div className={styles.panel} aria-label="Interactive agent action with approval gate">
      <div className={styles.panelHead}>
        <span>
          <Bot size={15} aria-hidden="true" />
          AGENT ACTION
        </span>
        <span className={styles.panelTag}>HITL GATE</span>
      </div>
      <div className={styles.agentBody}>
        <div className={styles.agentMode}>
          <span>EXECUTION MODE</span>
          <div className={styles.agentModeSwitch} role="group" aria-label="Execution mode">
            <button
              type="button"
              aria-pressed={mode === "autonomous"}
              onClick={() => {
                setMode("autonomous");
                setDecision("approved");
              }}
              className={mode === "autonomous" ? styles.agentModeActive : undefined}
            >
              AUTONOMOUS
            </button>
            <button
              type="button"
              aria-pressed={mode === "permission"}
              onClick={() => {
                setMode("permission");
                setDecision("paused");
              }}
              className={mode === "permission" ? styles.agentModeActive : undefined}
            >
              PERMISSION REQUIRED
            </button>
          </div>
        </div>
        <div className={styles.agentRequest}>
          <span className={styles.agentIcon}>
            <Bot size={16} aria-hidden="true" />
          </span>
          <span>
            <b>Post review summary to PR #284</b>
            <small>Write action · billing-api</small>
          </span>
          <em
            className={
              decision === "approved"
                ? styles.agentStatusApproved
                : decision === "rejected"
                ? styles.agentStatusRejected
                : undefined
            }
          >
            <LockKeyhole size={12} aria-hidden="true" />{" "}
            {decision === "paused" ? "PAUSED" : decision === "approved" ? "APPROVED" : "REJECTED"}
          </em>
        </div>
        <div
          className={`${styles.agentDecision} ${
            decision === "approved"
              ? styles.agentDecisionApproved
              : decision === "rejected"
              ? styles.agentDecisionRejected
              : ""
          }`}
        >
          <span>
            <i aria-hidden="true" />
            {decision === "paused"
              ? "Waiting for approval"
              : decision === "approved"
              ? "Action authorized"
              : "Action cancelled"}
          </span>
          <span className={styles.agentChoices}>
            <button type="button" onClick={() => setDecision("rejected")}>
              Reject
            </button>
            <button type="button" className={styles.agentApprove} onClick={() => setDecision("approved")}>
              Approve action
            </button>
          </span>
        </div>
      </div>
      <div className={styles.panelFoot}>
        <span>Approval gates stay visible</span>
        <span>Human control</span>
      </div>
    </div>
  );
}

function SourcePanel({ activeStep }: { activeStep: number }) {
  return (
    <div className={styles.source} aria-label="Illustrative pull request that stays in view">
      <div className={styles.sourceHead}>
        <span>
          <GitPullRequest size={15} aria-hidden="true" />
          SOURCE CHANGE
        </span>
        <span className={styles.panelTag}>PR #284</span>
      </div>
      <h3>Refund handling</h3>
      <p>Pull request #284</p>
      <div className={styles.sourceFile}>
        <Code2 size={16} aria-hidden="true" />
        <span>
          <small>CHANGED FILE</small>
          <b>PaymentService.ts</b>
        </span>
        <span className={styles.sourceDiff}>+14 −3</span>
      </div>
      <div className={styles.sourceLayers}>
        {workflowSteps.map((step, index) => (
          <div
            className={`${styles.sourceLayer} ${styles[step.tone]} ${
              index <= activeStep ? styles.sourceLayerOn : ""
            } ${index === activeStep ? styles.sourceLayerActive : ""}`}
            key={step.label}
          >
            <span>{step.label}</span>
            <i aria-hidden="true" />
          </div>
        ))}
      </div>
      <div className={styles.sourceFoot}>
        <i aria-hidden="true" />
        The change stays pinned while context opens
      </div>
    </div>
  );
}

function SectionSeam({ glow }: { glow?: boolean }) {
  return (
    <div className={`${styles.seam} ${glow ? styles.seamGlow : ""}`} data-seam aria-hidden="true">
      <span />
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerMain}>
        <div className={styles.footerBrand}>
          <Brand />
          <p>Code impact, product intent, and review evidence around the change.</p>
          <a href="https://github.com/GundlaNisha/TraceIQ" target="_blank" rel="noreferrer">
            Open source on GitHub <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
        <div className={styles.footerColumn}>
          <h2>PRODUCT</h2>
          <a href="#impact">Code impact</a>
          <a href="#intent">Requirement traceability</a>
          <a href="#review">Pull-request reviews</a>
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
          <h2>SUPPORT &amp; LEGAL</h2>
          <Link href="/contact">Contact support</Link>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms of use</Link>
          <a href="https://github.com/GundlaNisha/TraceIQ/issues" target="_blank" rel="noreferrer">
            Report an issue <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className={styles.footerBottom}>
        <span>© {new Date().getFullYear()} TraceIQ · MIT License</span>
        <span className={styles.footerNote}>Built in the open. Good engineering starts with context.</span>
        <Link href="/sign-up">
          Get started <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </footer>
  );
}

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [activeStep, setActiveStep] = useState(0);

  useLandingMotion(rootRef, setActiveStep);

  return (
    <div className={`${styles.page} ${landingFontClassName}`} ref={rootRef}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <SiteNavigation />

      <main id="main" tabIndex={-1}>
        <section className={styles.hero} data-hero aria-labelledby="hero-title">
          <div className={styles.heroField} aria-hidden="true">
            <span className={`${styles.heroGlow} ${styles.heroGlowBlue}`} data-parallax="0.16" />
            <span className={`${styles.heroGlow} ${styles.heroGlowCyan}`} data-parallax="0.12" />
            <span className={`${styles.heroGlow} ${styles.heroGlowMint}`} data-parallax="0.18" />
            <span className={styles.heroGrid} data-parallax="0.07" />
          </div>

          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <h1 id="hero-title" className={`${styles.heroEnter} ${styles.heroDelay1}`}>
                Know what a change touches before it merges.
              </h1>
              <p className={`${styles.heroLede} ${styles.heroEnter} ${styles.heroDelay2}`}>
                TraceIQ links every pull request to its downstream callers, Jira requirements, and review evidence so
                your team merges with full context.
              </p>
              <div className={`${styles.heroActions} ${styles.heroEnter} ${styles.heroDelay3}`}>
                <Link className={styles.primaryButton} href="/sign-up">
                  Get started with TraceIQ
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <a className={styles.ghostButton} href="#workflow">
                  Follow a trace
                  <ArrowDown size={16} aria-hidden="true" />
                </a>
              </div>
              <ul
                className={`${styles.heroFacts} ${styles.heroEnter} ${styles.heroDelay4}`}
                aria-label="Integration highlights"
              >
                <li>GitHub App</li>
                <li>Jira OAuth 2.0</li>
                <li>Tree-sitter code graph</li>
                <li>MCP ready</li>
              </ul>
            </div>

            <div className={`${styles.boardStage} ${styles.boardEnter}`}>
              <ChangeBoard />
            </div>
          </div>

          <a className={`${styles.heroCue} ${styles.heroEnter} ${styles.heroDelay4}`} href="#problem">
            <span>Scroll to follow the trace</span>
            <ArrowDown size={14} aria-hidden="true" />
          </a>
        </section>

        <SectionSeam glow />

        <section className={styles.daySection} id="problem" aria-labelledby="problem-title">
          <div className={styles.shell}>
            <div className={styles.problemHead}>
              <h2 id="problem-title" data-reveal>
                A one-line change can reach three repositories.
              </h2>
              <div className={styles.problemLede} data-reveal>
                <p>
                  Diffs, Jira tickets, and CI live in separate tabs. TraceIQ brings them into one reviewable trace.
                </p>
              </div>
            </div>

            <div className={styles.questionList}>
              <div className={styles.questionRow} data-reveal>
                <h3>What does this touch?</h3>
                <p>Tree-sitter maps changed symbols and 2-hop callers across every linked repo.</p>
                <span className={`${styles.questionTag} ${styles.azure}`}>CODE IMPACT</span>
              </div>
              <div className={styles.questionRow} data-reveal>
                <h3>Why does this exist?</h3>
                <p>Versioned Jira requirements stay pinned beside the code change.</p>
                <span className={`${styles.questionTag} ${styles.cyan}`}>PRODUCT INTENT</span>
              </div>
              <div className={styles.questionRow} data-reveal>
                <h3>What did we already learn?</h3>
                <p>Findings, project docs, and CI checks sit in the same review view.</p>
                <span className={`${styles.questionTag} ${styles.mint}`}>REVIEW CONTEXT</span>
              </div>
            </div>

            <p className={styles.problemClose} data-reveal>
              One trace. Three answers. Before the merge button.
            </p>
          </div>
        </section>

        <SectionSeam />

        <section className={styles.nightSection} id="workflow" aria-labelledby="workflow-title">
          <div className={styles.shell}>
            <div className={styles.sectionHead}>
              <h2 id="workflow-title" data-reveal>
                One pull request. Four layers of proof.
              </h2>
              <p data-reveal>
                Follow the same trace a reviewer follows. The source change stays pinned while each layer opens beside
                it.
              </p>
            </div>

            <div className={styles.workflowGrid} data-workflow-grid>
              <div className={styles.workflowSticky}>
                <SourcePanel activeStep={activeStep} />
              </div>
              <div className={styles.steps}>
                <span className={styles.stepRail} aria-hidden="true">
                  <i
                    className={styles.stepRailFill}
                    style={{ transform: `scaleY(${(activeStep + 1) / workflowSteps.length})` }}
                  />
                </span>
                {workflowSteps.map((step, index) => (
                  <div
                    className={`${styles.step} ${styles[step.tone]} ${
                      index === activeStep ? styles.stepActive : ""
                    }`}
                    data-step
                    key={step.label}
                  >
                    <span className={styles.stepMark}>
                      <i aria-hidden="true" />
                    </span>
                    <span className={styles.stepLabel}>{step.label}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                    <span className={styles.stepDetail}>{step.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <SectionSeam />

        <section className={styles.daySection} id="platform" aria-labelledby="platform-title">
          <div className={styles.shell}>
            <div className={styles.sectionHead}>
              <h2 id="platform-title" data-reveal>
                Every layer stays inspectable.
              </h2>
              <p data-reveal>
                No score without evidence. Each panel below is a view a reviewer actually works in.
              </p>
            </div>

            <div className={styles.evidenceList}>
              <article className={`${styles.evidenceRow} ${styles.azure}`} id="impact" data-reveal>
                <div className={styles.evidenceCopy}>
                  <span className={styles.evidenceTag}>
                    <Network size={15} aria-hidden="true" /> CODE IMPACT
                  </span>
                  <h3>Follow a change into the code it reaches.</h3>
                  <p>
                    Maps symbols and 1-hop / 2-hop callers across every repository in the project.
                  </p>
                  <a href="/docs?section=architecture">
                    How the code graph is built <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </div>
                <ImpactPanel />
              </article>

              <article className={`${styles.evidenceRow} ${styles.cyan} ${styles.evidenceFlip}`} id="intent" data-reveal>
                <div className={styles.evidenceCopy}>
                  <span className={styles.evidenceTag}>
                    <FileText size={15} aria-hidden="true" /> PRODUCT INTENT
                  </span>
                  <h3>Keep the requirement at the version the review sees.</h3>
                  <p>
                    Jira updates create versioned snapshots so reviews always match the spec at hand.
                  </p>
                  <a href="/docs?section=getting-started">
                    Link a requirement <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </div>
                <RequirementPanel />
              </article>

              <article className={`${styles.evidenceRow} ${styles.mint}`} id="review" data-reveal>
                <div className={styles.evidenceCopy}>
                  <span className={styles.evidenceTag}>
                    <GitPullRequest size={15} aria-hidden="true" /> PR REVIEW
                  </span>
                  <h3>Review the change and the reason together.</h3>
                  <p>
                    Grounded findings, code suggestions, project docs, and CI checks attached to every PR.
                  </p>
                  <a href="/docs?section=api-reference">
                    Explore review context <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </div>
                <ReviewPanel />
              </article>

              <article className={`${styles.evidenceRow} ${styles.blue} ${styles.evidenceFlip}`} data-reveal>
                <div className={styles.evidenceCopy}>
                  <span className={styles.evidenceTag}>
                    <Bot size={15} aria-hidden="true" /> GOVERNED AGENT
                  </span>
                  <h3>Keep every agent action auditable.</h3>
                  <p>
                    The agent can investigate or summarize on its own, or pause for approval on actions that need a
                    person. Permission mode is visible, never implicit.
                  </p>
                  <a href="/docs?section=mcp-server">
                    Read about agent permissions <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </div>
                <AgentPanel />
              </article>
            </div>
          </div>
        </section>

        <SectionSeam />

        <section className={styles.nightSection} id="mcp" aria-labelledby="mcp-title">
          <div className={styles.shell}>
            <div className={styles.sectionHead}>
              <h2 id="mcp-title" data-reveal>
                The same trace, inside the agent&apos;s editor.
              </h2>
              <p data-reveal>
                Connect Antigravity, Cursor, or Claude via MCP to query your workspace&apos;s code graph,
                requirements, and PR reviews.
              </p>
            </div>

            <div className={styles.mcpGrid}>
              <div className={styles.mcpCopy} data-reveal>
                <p>
                  Every call is workspace-scoped via OAuth 2.1 (PKCE) with live RBAC role checks. High-impact
                  actions pause for a 300-second approval, and heavy indexing or impact jobs return a pollable job ID.
                </p>

                <ul className={styles.mcpTransports}>
                  <li className={`${styles.mcpTransport} ${styles.azure}`}>
                    <span className={styles.mcpTransportIcon}>
                      <Code2 size={16} aria-hidden="true" />
                    </span>
                    <span>
                      <b>Local stdio</b>
                      <small>traceiq-mcp beside the client · JSON-RPC</small>
                    </span>
                    <code className={styles.mcpTransportCode}>STDIO</code>
                  </li>
                  <li className={`${styles.mcpTransport} ${styles.mint}`}>
                    <span className={styles.mcpTransportIcon}>
                      <Network size={16} aria-hidden="true" />
                    </span>
                    <span>
                      <b>Hosted Streamable HTTP</b>
                      <small>OAuth 2.1 · PKCE S256 · rotating refresh</small>
                    </span>
                    <code className={styles.mcpTransportCode}>/mcp</code>
                  </li>
                </ul>

                <Link className={styles.textLink} href="/docs?section=mcp-server">
                  Read the MCP server docs <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              <div className={styles.mcpStack} data-reveal>
                <div
                  className={styles.mcpPanel}
                  role="img"
                  aria-label="Governed MCP calls: reads are allowed, impact analysis queues a job, and destructive or external actions wait on human approval"
                >
                  <div className={styles.mcpPanelHead}>
                    <span>
                      <LockKeyhole size={14} aria-hidden="true" />
                      GOVERNED CALLS
                    </span>
                    <span className={styles.panelTag}>OAUTH 2.1 · RBAC</span>
                  </div>
                  <div className={styles.mcpActor}>
                    <span>
                      WORKSPACE <b>platform-core</b>
                    </span>
                    <span>
                      ACTOR <b>member</b>
                    </span>
                    <span>
                      SCOPES <b>read · write</b>
                    </span>
                  </div>
                  <div className={styles.mcpCalls}>
                    {mcpCalls.map((call) => (
                      <div className={styles.mcpCall} key={call.tool}>
                        <span>
                          <code>{call.tool}</code>
                          <span className={styles.mcpCallMeta}>{call.meta}</span>
                        </span>
                        <span className={`${styles.mcpCallOutcome} ${styles[call.tone]}`}>{call.outcome}</span>
                      </div>
                    ))}
                  </div>
                  <div className={styles.mcpFoot}>Role re-checked on every call · 34 governed tools across 7 domains</div>
                </div>
              </div>
            </div>

          </div>
        </section>

        <SectionSeam />

        <section className={styles.compareSection} id="comparison" aria-labelledby="comparison-title">
          <div className={styles.shell}>
            <div className={styles.compareIntro} data-reveal>
              <h2 id="comparison-title">Keep your checks. Add the missing context.</h2>
              <p>
                TraceIQ is not a static analysis or security scanner. It sits beside the tools already gating your
                builds and answers the question they were never built for: what does this change reach, and why does it
                exist?
              </p>
            </div>

            <p className={styles.scrollHint} aria-hidden="true">
              Swipe to compare <ArrowRight size={13} />
            </p>
            <div className={styles.tableScroll} role="region" aria-label="TraceIQ, SonarQube, and CodeRabbit feature comparison" tabIndex={0} data-reveal>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">
                      <span>CAPABILITY</span>
                    </th>
                    <th scope="col" className={styles.tableTrace}>
                      <span>TRACEIQ</span>
                    </th>
                    <th scope="col">
                      <a href="https://www.sonarsource.com/products/sonarqube/" target="_blank" rel="noreferrer">
                        SONARQUBE <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    </th>
                    <th scope="col">
                      <a href="https://www.coderabbit.ai/" target="_blank" rel="noreferrer">
                        CODERABBIT <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonFeatures.map((row) => (
                    <tr key={row.feature}>
                      <th scope="row">{row.feature}</th>
                      {[row.traceiq, row.sonarqube, row.coderabbit].map((available, index) => (
                        <td
                          className={index === 0 ? styles.tableTrace : undefined}
                          key={`${row.feature}-${index}`}
                          aria-label={`${["TraceIQ", "SonarQube", "CodeRabbit"][index]}: ${
                            available ? "capability listed" : "no equivalent capability listed here"
                          }`}
                        >
                          {available ? (
                            <Check size={17} aria-hidden="true" />
                          ) : (
                            <span className={styles.tableDash} aria-hidden="true" />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={styles.tableNote} data-reveal>
              Checks reflect capabilities listed in public product materials. A dash means an equivalent capability is
              not listed here; product scope and plan availability vary. See{" "}
              <a href="https://www.sonarsource.com/products/sonarqube/" target="_blank" rel="noreferrer">
                SonarQube
              </a>{" "}
              and{" "}
              <a href="https://www.coderabbit.ai/pricing" target="_blank" rel="noreferrer">
                CodeRabbit
              </a>{" "}
              for current details.
            </p>
          </div>
        </section>

        <SectionSeam />

        <section className={styles.nightSection} id="integrations" aria-labelledby="integrations-title">
          <div className={styles.shell}>
            <div className={styles.integrationGrid}>
              <div className={styles.integrationCopy} data-reveal>
                <h2 id="integrations-title">Connects to the work you already have.</h2>
                <p>
                  Group GitHub repositories into one project, link the Jira requirements that scope them, and reach the
                  same context from MCP clients and coding agents.
                </p>
                <Link className={styles.textLink} href="/docs?section=mcp-server">
                  Explore integrations and MCP <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              <div className={styles.integrationPanel} data-reveal>
                <div className={styles.panelHead}>
                  <span>
                    <Workflow size={15} aria-hidden="true" />
                    CONNECTED SOURCES
                  </span>
                  <span className={styles.panelTag}>PROJECT CONTEXT</span>
                </div>
                <div className={styles.integrationRow}>
                  <span className={`${styles.integrationIcon} ${styles.blue}`}>
                    <GitBranch size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <b>GitHub</b>
                    <small>Repositories · pull requests · CI context</small>
                  </span>
                  <Check size={16} aria-hidden="true" />
                </div>
                <div className={styles.integrationRow}>
                  <span className={`${styles.integrationIcon} ${styles.cyan}`}>
                    <FileText size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <b>Jira</b>
                    <small>Linked, versioned product requirements</small>
                  </span>
                  <Check size={16} aria-hidden="true" />
                </div>
                <div className={styles.integrationRow}>
                  <span className={`${styles.integrationIcon} ${styles.mint}`}>
                    <Workflow size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <b>MCP clients</b>
                    <small>Agent tools with workspace permissions</small>
                  </span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </div>
                <div className={styles.integrationFoot}>
                  <LockKeyhole size={14} aria-hidden="true" />
                  Workspace access and action approvals stay visible.
                </div>
              </div>
            </div>
          </div>
        </section>

        <SectionSeam />

        <section className={styles.faqSection} id="faq" aria-labelledby="faq-title">
          <div className={styles.shell}>
            <div className={styles.faqGrid}>
              <div className={styles.faqIntro} data-reveal>
                <h2 id="faq-title">Frequently asked questions.</h2>
                <p>
                  Clear answers about impact analysis, review context, and control.
                </p>
                <Link className={styles.textLink} href="/docs">
                  Read the docs <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
              <div className={styles.faqList} data-reveal>
                {faqs.map(({ question, answer }) => (
                  <details className={styles.faqItem} key={question}>
                    <summary>
                      {question}
                      <ChevronDown size={18} aria-hidden="true" />
                    </summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <SectionSeam />

        <section className={styles.closingSection} aria-labelledby="closing-title">
          <div className={styles.shell}>
            <div className={styles.closing} data-reveal>
              <div className={styles.closingCopy}>
                <h2 id="closing-title">Ship every pull request with full context.</h2>
                <p>
                  Bring code impact, product intent, and review evidence into one trace. Start with a repository; the
                  context follows.
                </p>
                <div className={styles.closingActions}>
                  <Link className={styles.primaryButton} href="/sign-up">
                    Get started with TraceIQ
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                  <Link className={styles.ghostButton} href="/docs?section=getting-started">
                    Read the quickstart
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </div>
              <div className={styles.closingBoard} aria-label="Illustrative cleared review board">
                <div className={styles.closingBoardHead}>
                  <span>
                    <Layers3 size={15} aria-hidden="true" /> TRACE / PR–284
                  </span>
                  <span className={styles.panelTag}>READY</span>
                </div>
                <div className={styles.closingBoardRow}>
                  <span>CHANGE</span>
                  <b>PaymentService.ts</b>
                  <em>CLEARED</em>
                </div>
                <div className={styles.closingBoardRow}>
                  <span>IMPACT</span>
                  <b>6 callers · 3 repositories</b>
                  <em>CLEARED</em>
                </div>
                <div className={styles.closingBoardRow}>
                  <span>INTENT</span>
                  <b>PAY-12 · v3</b>
                  <em>CLEARED</em>
                </div>
                <div className={styles.closingBoardRow}>
                  <span>REVIEW</span>
                  <b>Evidence attached</b>
                  <em>READY</em>
                </div>
                <div className={styles.closingBoardFoot}>
                  <span>The team makes the call.</span>
                  <Check size={15} aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
