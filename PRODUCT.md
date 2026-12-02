# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Engineering leads and platform teams coordinating changes across multiple repositories. They need reviewers to understand a pull request's likely impact and the product intent behind it.

## Product Purpose

TraceIQ connects repository code relationships, Jira requirements, shared project documents, pull request reviews, and available CI signals so teams can investigate change impact before merge.

## Positioning

TraceIQ links AST-based impact analysis to versioned product requirements and pull request review history, with a governed AI agent available for engineering tasks.

## Operating Context

Teams connect GitHub repositories to projects, map Jira requirements to repositories, and add shared project documents. Reviewers use impact paths and requirement context while inspecting pull requests. Agent actions can run autonomously or pause for approval according to the selected execution mode.

## Capabilities and Constraints

- Projects can group multiple GitHub repositories.
- Tree-sitter parses supported languages into symbols and dependency edges; impact analysis follows direct and second-degree callers.
- Jira issue updates create versioned requirement snapshots.
- Pull request reviews can use linked requirements and shared project documents, and can include concrete code suggestions.
- Available CI context and review findings are surfaced with pull request context.
- Do not claim that TraceIQ replaces static analysis or security scanning platforms; it provides change-impact and product-context workflows alongside existing checks.

## Evidence on Hand

- [README.md](README.md) documents the product purpose, architecture, feature behavior, and constraints.
- [frontend/public/logo.png](frontend/public/logo.png) is the current product logo.
- No verified customer testimonials, adoption metrics, or comparative benchmarks are established in the repository. Do not invent them.

## Product Principles

- Make the evidence behind impact findings inspectable.
- Keep product intent close to the change it informs.
- Preserve human control over agent actions that require approval.
- Add context around the team's existing repositories and review workflow.
