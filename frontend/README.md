# ⚡ TraceIQ — Modern Frontend

The frontend for **TraceIQ** is a high-performance, accessible web application built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, and **shadcn/ui** components. It integrates continuous requirements traceability, interactive blast-radius call graphs, sub-15ms code search, automated PR reviews, and an OAuth 2.1 Agent Consent flow.

---

## 🚀 Key Modules & Pages

- **Dashboard (`/`)**: Real-time compliance health score, recent PR review verdicts, active sync jobs, and workspace activity stream.
- **Workspaces (`/workspaces`, `/join/[token]`)**: RBAC workspace switcher (Owner, Admin, Member, Viewer) with secure tokenized invitations.
- **Repositories (`/repositories`)**: GitHub repository manager, AST Tree-sitter indexing status, and auto-review triggers.
- **Requirements & Blast Radius (`/requirements`, `/analysis/[id]`)**: Product specification revision history, Jira sync status, and interactive React Flow 2-hop blast radius graph visualization.
- **Sub-15ms Code Search (`/search`)**: Real-time Reciprocal Rank Fusion (RRF) search across AST symbols, semantic embeddings, and lexical tsvectors.
- **Automated PR Reviews (`/reviews`, `/reviews/[id]`)**: Line-level gap findings against requirement acceptance criteria, side-by-side diff inspection, and GitHub check run correlation.
- **Traceability Matrix (`/traceability`)**: Continuous compliance ledger mapping requirements &rarr; blast radius &rarr; PR reviews &rarr; Jira tickets.
- **OAuth 2.1 Agent Consent (`/mcp/authorize`)**: Governed authorization screen for external AI coding agents (Antigravity CLI `agy`, Claude Desktop, Cursor) with workspace scoping and permission review (`read`, `write`, `admin`, `external`).

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router & Server Components) |
| **Runtime** | [React 19](https://react.dev/) + React DOM 19 |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/) + `@tailwindcss/typography` |
| **UI Components** | [shadcn/ui](https://ui.shadcn.com/) + [Radix UI / Base UI](https://base-ui.com/) |
| **State Management** | [Zustand](https://zustand.docs.pmnd.rs/) + [TanStack Query v5](https://tanstack.com/query/latest) |
| **Visualizations** | [React Flow](https://reactflow.dev/) + [Dagre](https://github.com/dagrejs/dagre) graph layout engine |
| **Authentication** | [Clerk](https://clerk.com/) (`@clerk/nextjs`) |
| **Diff & Markdown** | `react-diff-viewer-continued`, `react-markdown`, `remark-gfm`, `prismjs` |
| **Testing** | [Vitest](https://vitest.dev/), Testing Library, [Playwright](https://playwright.dev/) |

---

## 📦 Setup & Installation

### 1. Prerequisites
- **Node.js**: `v20.x` or `v22.x` (LTS)
- **npm** or **pnpm**

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.local.example` to `.env.local`:
```bash
cp .env.local.example .env.local
```

| Variable | Description | Example / Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend FastAPI Gateway URL | `http://localhost:8000` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk Frontend Publishable Key | `pk_test_...` |
| `CLERK_SECRET_KEY` | Clerk Backend Secret Key | `sk_test_...` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Route for sign-in page | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Route for sign-up page | `/sign-up` |
| `NEXT_PUBLIC_USE_MOCK` | Enable local mock fixtures | `false` (set `true` for offline UI testing) |

---

## 💻 Development & Build Scripts

```bash
# Start local development server on port 3000
npm run dev

# Run TypeScript typecheck without emitting output
npx tsc --noEmit

# Run ESLint checks
npm run lint

# Run Vitest component and hook test suite
npm test

# Run tests in watch mode
npm run test:watch

# Run Playwright E2E integration tests
npm run e2e

# Build production standalone bundle
npm run build

# Start production server
npm run start
```

---

## 🧪 Testing & Quality Assurance

- **Unit & Component Tests**: 28+ test suites executed via Vitest and `@testing-library/react`.
  ```bash
  npm test
  ```
- **Type Checking**: Strict TypeScript validation across all routes, components, and API client interfaces:
  ```bash
  npx tsc --noEmit
  ```
- **Mock Data Mode**: Allows developing and testing frontend pages completely offline using fixtures in `lib/mock-data/` by setting `NEXT_PUBLIC_USE_MOCK=true`.
