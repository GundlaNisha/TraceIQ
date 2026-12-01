# Project-wide repositories and requirements: implementation plan

## Goal

Let a company organize multiple GitHub repositories under a project, import repositories from a GitHub organization, and maintain shared project requirements (including PRD/BRD material) that can be related to one or more repositories. Keep workspace membership as the tenant boundary and preserve existing repository-based review and requirement flows.

## Current state and constraints

- A `Workspace` owns membership and currently links repositories through nullable `repositories.workspace_id`.
- A repository belongs to one importing user and has a GitHub installation ID. GitHub installations are currently user-owned.
- Requirements require a `repository_id`; impact analysis and PR review also expect a concrete repository.
- Existing workspace APIs aggregate repositories and requirements. Existing analysis workers and review services are repository-scoped.
- The GitHub installation callback imports repositories, but the current inventory path does not establish a project relationship or a durable organization inventory workflow.

Therefore introduce a logical `Project` inside a workspace. Keep workspace membership as the initial authorization boundary; do not invent a narrower project ACL until the UI and role semantics can enforce it consistently. Use a many-to-many project/repository link because repositories may be shared by projects. Make project requirements canonical and explicitly map them to zero or more repositories. For compatibility, legacy repository requirements remain valid and are visible through a project when their repository is linked.

## End-to-end workflow

1. A workspace admin creates a project (name, description, optional organization/account association).
2. An authorized admin connects/chooses a GitHub App installation for that workspace and selects an organization or account. TraceIQ fetches the complete repository inventory using paginated GitHub API requests, storing provider IDs and sync metadata idempotently.
3. The admin selects repositories to import/link to the project. Linking is separate from indexing; existing repositories retain their sync settings, and the admin explicitly starts indexing where needed.
4. A manager creates a project requirement directly or uploads a PRD/BRD. Uploaded source files are private, size/type limited, malware-scanned where infrastructure supports it, versioned, and parsed asynchronously. Parsing produces draft requirement candidates with source provenance; a manager reviews and approves/rejects them. AI output never silently becomes authoritative requirements.
5. Approved project requirements can be mapped to one or more project repositories. PR review and impact analysis receive the project requirements plus the repository-specific subset, while execution continues against one concrete repository at a time.
6. Users see project repositories, source documents, requirements, mappings, sync/indexing status, and activity in a project workspace UI. Failures are surfaced with retryable statuses and audit events.

## Data model and migration

### Initial delivery

- `projects`: UUID, workspace FK, name, slug, description, created_by, timestamps; unique `(workspace_id, slug)`.
- `project_repositories`: project FK, repository FK, linked_by, timestamps; unique `(project_id, repository_id)` and indexes in both lookup directions.
- Add `github_repository_id` (provider numeric ID, unique when non-null), `github_owner`, `github_visibility`, `github_archived`, and inventory timestamps to repositories; keep existing URL/name fields for compatibility.
- Add nullable `project_id` to requirements for canonical project scope; preserve required `repository_id` during initial migration so current analysis and review callers remain valid. Project requirements choose a primary repository at creation and can then map to more repositories using `project_requirement_repositories`.
- Add `project_documents` for immutable UTF-8 `.md`/`.txt` source versions, with sanitized display filename, case-insensitive filename key, uploader, byte limit, version, and SHA-256. Keep content behind workspace authorization in the database; render it as plain text only.
- Add the new model imports to Alembic metadata discovery. Migration backfills one default project for every workspace with linked repositories/requirements, links repositories, and attaches existing workspace requirements where safely inferable. Migration is additive and downgrade removes only new objects/columns; it does not delete existing requirements or repository data.

### Follow-on document ingestion

- Expand source support with private object storage for binary originals, detected MIME, scan/parse state, and retention. Never store raw files in a public path or expose storage keys.
- Extraction records preserve immutable source version, parser version, extracted text location, and errors.
- `requirement_candidates` stores proposed title/text, source document version and page/section provenance, extraction state, reviewer, decision, and resulting requirement ID.
- Require private object storage, signed short-lived downloads, upload limits, MIME sniffing, malware scanning, text extraction limits, and tenant-scoped authorization before enabling uploads.

## Backend and API

- Add workspace-scoped project CRUD/list/detail endpoints; mutation requires workspace admin/owner. Every endpoint checks membership before loading project data and filters joins by workspace.
- Add project repository list/link/unlink endpoints. Linking requires admin/owner; unlinking prevents removing a repository if active jobs require it only if existing job semantics demand that constraint. Do not delete the repository when unlinking.
- Add GitHub installation/org inventory endpoints with admin authorization, installation-token scope checks, pagination, bounded page size, timeouts, rate-limit handling, and idempotent upsert by provider repository ID. Never trust a client-supplied owner/repository URL as authorization; verify it against the selected installation's inventory.
- Add project requirement create/list/update and repository mapping endpoints. Keep legacy `/requirements` APIs operational. Cross-project IDs are rejected even if valid UUIDs.
- Keep provider calls in a service layer and use background jobs for indexing or document parsing; do not hold HTTP requests open for expensive work. Persist job states and safe, user-readable errors.
- Add audit events for installation selection, inventory sync, repository link/unlink, source upload, candidate approval/rejection, and requirement mapping.

## Frontend

- Add a Projects area under the active workspace: project list, project create/edit, project detail with tabs for Repositories, Requirements, and Sources.
- Add an organization inventory picker: choose installation/account, search/filter and paginate repositories, select/link in bulk, clearly distinguish linked/imported/indexed states, and report partial failures.
- Add a project requirement editor and repository mapping selector. Show legacy repository requirements in a clearly labeled compatibility section.
- Add source upload and review screens. Current upload supports UTF-8 `.md` and `.txt` (1 MiB maximum); do not add PDF/DOCX parsing until private object storage, malware scanning, and bounded parsers are configured. Show provenance and require explicit approval before creating canonical requirements.
- Use existing API client, query cache conventions, workspace selection, loading/error/empty states, keyboard-accessible dialogs, and permission-aware actions.

## Security, reliability, and performance guardrails

- Workspace membership is checked server-side on every project/document/requirement/repository operation; client UI visibility is not authorization.
- Only owner/admin roles can change projects, installations, repository links, and global requirements. Existing member/viewer capabilities remain unchanged.
- GitHub App installation tokens remain server-side, short-lived, and installation-scoped. Encrypt persisted credentials/secrets if any are added; do not persist access tokens in the initial schema.
- Use provider IDs and verified installation inventory to prevent repository spoofing and duplicate imports. Paginate with bounded loops and handle 403/429/provider outages without partial destructive reconciliation.
- Treat source documents as untrusted reference data. Current source uploads are plain text only, do not enter agent prompts, and are not converted into requirements automatically.
- Do not infer cross-repository dependencies without evidence. Existing analysis remains repository-specific; project context provides requirement scope and explicit mappings.
- Cache only authorization-safe summaries and invalidate workspace/project caches after mutations. Avoid returning internal storage paths, tokens, stack traces, or provider response bodies.
- Add indexes for all workspace/project/repository foreign-key lookups and pagination; use bounded list sizes.

## Delivery slices and acceptance criteria

### Slice A (implemented on this branch)

- Add projects and repository joins with a safe additive migration and default-project backfill.
- Expose permission-checked project CRUD and repository link/list APIs.
- Add project UI and move/import existing workspace repositories into projects.
- Persist GitHub provider repository identity and implement organization inventory pagination/upsert where current installation credentials support it.
- Add project-scoped requirements and repository mappings while keeping current repository requirement APIs working.
- Add versioned UTF-8 Markdown/text project source uploads; canonical requirements remain manually reviewed and approved.

Acceptance: a workspace admin can create a project, list/select repositories from the connected GitHub installation, link multiple repositories, upload/view versioned text source material, create a shared requirement, map it to selected repos, and see the resulting state after reload. Mapped requirements appear in repository-specific requirement lists, PR matching, traceability, and per-repository impact analysis. A non-member cannot read project data; a viewer/member cannot perform admin mutations. Existing single-repository requirement/review paths remain valid.

### Slice B (document ingestion)

Implement private, scanned, versioned PRD/BRD uploads and asynchronous extraction candidates with provenance and human approval. Do not ship upload UI before private storage, scanning, and limits are configured.

### Slice C (project-aware analysis)

Pass project requirement context into per-repository PR review/impact jobs and report requirement coverage across mapped repositories. Add cross-repository evidence only when dependency discovery proves the relationship.

### Slice D (enterprise hardening)

Add project-level ACLs only if required, SSO/SCIM integration, retention controls, exports, audit UI, and scale testing for very large GitHub organizations.

## Operational rollout

1. Deploy additive migration before application code that reads new tables/columns.
2. Deploy API and UI with legacy routes preserved; verify default-project backfill counts and repository identity deduplication.
3. Enable organization inventory to workspace admins and monitor GitHub API rate limits and sync failures.
4. Enable document ingestion only after storage, scanning, and retention settings are configured.
5. Roll back by disabling new endpoints/UI first, then downgrading only if no new project data must be retained. Never automatically drop or rewrite user source documents during rollback.
