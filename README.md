# Taskora

> **Make teamwork flow.** A modern team collaboration and project management workspace.

Taskora is a full-stack TypeScript application for organizing team work in workspaces. It provides workspace and project management, Kanban boards, task dependencies, subtasks, labels, attachments, calendar and timeline views, saved task views, team workload, and workspace analytics.

This README is the main entry point for developers and reviewers. A more detailed, plain-text architecture and maintenance reference is available in [`TASKORA_PROJECT_OVERVIEW.txt`](./TASKORA_PROJECT_OVERVIEW.txt).

> **Project status:** the repository contains substantial implemented functionality, but it should not be treated as production-hardened solely because the build passes. Dependency installation, database migrations, deployment configuration, and several security items still require attention. See [Known limitations](#known-limitations) and [Security](#security).

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Data model](#data-model)
- [API overview](#api-overview)
- [Prerequisites](#prerequisites)
- [Environment variables](#environment-variables)
- [Local development](#local-development)
- [Database setup](#database-setup)
- [Build and production startup](#build-and-production-startup)
- [Testing and verification](#testing-and-verification)
- [Deployment](#deployment)
- [Security](#security)
- [Known limitations](#known-limitations)
- [Development guidelines](#development-guidelines)
- [Documentation and licensing](#documentation-and-licensing)

---

## Features

### Accounts and workspaces

- Email/password registration, login, logout, and authenticated session lookup.
- Google sign-in through Firebase, with server-side Firebase ID-token verification.
- Database-backed, HttpOnly session cookies.
- Password reset, email verification, and resend-verification workflows.
- Profile name and password management.
- Workspace creation, editing, switching, and owner-confirmed deletion.
- Owner, admin, and member workspace roles.
- Workspace invitations, invitation revocation, and authenticated acceptance.
- Member role changes, member removal, and ownership transfer.

### Projects and tasks

- Project creation, editing, deletion, owners, members, statuses, colors, and dates.
- Default Kanban columns: **To Do**, **In Progress**, **In Review**, and **Done**.
- Board column creation, editing, deletion, and reordering.
- Task creation, editing, deletion, movement, and status changes.
- Low, medium, high, and urgent task priorities.
- Multiple task assignees, with a legacy primary-assignee field retained.
- Project labels and task-label assignment.
- Subtask creation, editing, completion, deletion, and reordering.
- Task dependencies in both directions, including self-dependency and cycle checks.
- Task detail drawer for metadata, subtasks, dependencies, and attachments.

### Productivity and visibility

- My Tasks views for assigned, created, due today, upcoming, overdue, and completed work.
- Filters, sorting, pagination, and saved My Tasks views.
- Monthly and weekly calendar views with tasks, milestones, and filters.
- Project timeline and milestone management.
- Workspace analytics, completion charts, status/priority distributions, project progress, and dependency insights.
- Team workload metrics.
- Global workspace search and keyboard-accessible quick search.
- Responsive layout, keyboard shortcuts, loading/empty/error states, toasts, and light/dark/system themes.

### Optional integrations

- **Resend** for verification, password-reset, and invitation emails.
- **Cloudinary** for authenticated task-attachment storage and signed download URLs.
- Attachment filename sanitization, MIME allowlisting, binary signature checks, text/JSON validation, and a 10 MB upload limit.

### Placeholders or not currently implemented as live capabilities

- The **Activity** page is a placeholder; there is no activity event model or activity API pipeline.
- There is no WebSocket/SSE collaboration transport, presence indicator, typing state, or live conflict-resolution protocol. Some pages reload on window focus, which is not real-time synchronization.
- `@google/genai` and `GEMINI_API_KEY` are declared, but current application source does not implement a Gemini/AI route.
- Avatar upload is explicitly reported as unavailable by the API.
- Comments, mentions, and notifications are not standalone implemented models or APIs.

---

## Architecture

Taskora uses a same-origin client/API architecture:

```text
Browser
  |
  |  React SPA
  |  - React Router
  |  - relative /api requests
  |  - Firebase Google sign-in popup
  v
Express + TypeScript server (server.ts)
  |
  +--> Authentication/session middleware
  +--> Workspace/project authorization
  +--> Zod request validation
  +--> Application services
  |      |
  |      +--> Drizzle ORM + node-postgres --> PostgreSQL
  |      +--> Firebase Admin --> Google ID-token verification
  |      +--> Resend adapter --> transactional email (optional)
  |      +--> Cloudinary adapter --> attachments (optional)
  |
  +--> Production static files from dist/
```

In non-production mode, the same Express process creates a Vite middleware server for the React application. In production mode, it serves the built `dist/` directory and falls back to `index.html` for SPA routes.

The browser uses relative API URLs through `src/lib/api.ts`; it does not require a separately configured API origin in normal same-origin deployment.

---

## Technology stack

### Frontend

| Area | Technology |
|---|---|
| UI | React 19, React DOM |
| Language | TypeScript, JSX with `react-jsx` |
| Build tool | Vite 8 |
| Routing | React Router 7 |
| Styling | Tailwind CSS 4, `@tailwindcss/vite`, custom CSS |
| Icons | Lucide React |
| Drag and drop | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| Identity client | Firebase JavaScript SDK |
| API access | Browser `fetch` |
| Preferences | `localStorage` for theme and sidebar settings |

### Backend

| Area | Technology |
|---|---|
| Runtime | Node.js |
| HTTP framework | Express 4 |
| TypeScript execution | `tsx` |
| Validation | Zod 4 |
| Database access | `pg` and `drizzle-orm` |
| Schema tooling | `drizzle-kit` |
| Identity verification | Firebase Admin |
| Cookies | `cookie-parser` and HttpOnly session cookies |
| Rate limiting | `express-rate-limit` |
| Multipart uploads | Multer |
| Environment loading | `dotenv` |
| Cryptography | Node.js `crypto` |
| External HTTP adapters | Native `fetch` |

### Data and external services

- **PostgreSQL:** system of record for users, workspaces, projects, tasks, and related data.
- **Firebase:** Google identity-provider integration; Taskora issues its own database-backed session after verifying the Firebase ID token.
- **Resend:** optional transactional email.
- **Cloudinary:** optional attachment object storage.

---

## Project structure

```text
.
├── server.ts                         # Express composition root and startup
├── package.json                      # Scripts and dependencies
├── bun.lock                          # Bun lockfile
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite, React, and Tailwind configuration
├── index.html                        # SPA HTML entry point
├── metadata.json                     # Product metadata/capability declaration
├── firebase-applet-config.json       # Firebase web configuration; no values reproduced here
├── .env.example                      # Environment template
├── .gitignore                        # Ignore rules for local environment/build files
├── README.md                         # This developer guide
├── TASKORA_PROJECT_OVERVIEW.txt      # Extended project and maintenance reference
│
├── src/
│   ├── main.tsx                      # Browser entry point
│   ├── App.tsx                       # Routes and lazy-loaded pages
│   ├── index.css                     # Global styles and design tokens
│   ├── db/
│   │   ├── schema.ts                 # Drizzle schema and relations
│   │   ├── index.ts                  # PostgreSQL pool and Drizzle client
│   │   └── drizzle.config.ts         # Drizzle configuration
│   ├── pages/
│   │   ├── DashboardPage.tsx
│   │   ├── ProjectsPage.tsx
│   │   ├── ProjectOverviewPage.tsx
│   │   ├── ProjectBoardPage.tsx
│   │   ├── ProjectListPage.tsx
│   │   ├── ProjectTimelinePage.tsx
│   │   ├── MyTasksPage.tsx
│   │   ├── CalendarPage.tsx
│   │   ├── TeamPage.tsx
│   │   ├── ActivityPage.tsx          # Placeholder activity screen
│   │   ├── SettingsPage.tsx
│   │   └── auth/                     # Login, signup, reset, verification, invitation pages
│   ├── layouts/
│   │   ├── AppLayout.tsx             # Authenticated application shell
│   │   └── AuthLayout.tsx
│   ├── components/
│   │   ├── ui/                       # Buttons, dialogs, forms, feedback, etc.
│   │   ├── projects/                 # Board/task/project components
│   │   ├── workspace/                # Workspace creation and switching
│   │   └── layout/                   # Header, sidebar, search, shortcuts
│   ├── context/
│   │   └── AuthContext.tsx
│   ├── hooks/                        # Toast and media-query hooks
│   ├── lib/
│   │   ├── api.ts                    # Shared API error and fetch helper
│   │   ├── firebase.ts               # Browser Firebase setup
│   │   └── firebase-admin.ts         # Server Firebase Admin setup
│   ├── theme/                        # Theme provider
│   ├── types/                        # Shared frontend types
│   ├── utils/                        # Calendar, task, route, validation, and theme helpers
│   └── assets/                       # Static assets
│
└── server/
    ├── middleware/
    │   └── auth.ts                   # Session, Origin, workspace, and rate-limit checks
    ├── routes/
    │   ├── auth.ts                   # Authentication and account-token routes
    │   ├── users.ts                  # Current-user profile/password routes
    │   ├── workspaces.ts             # Workspaces, members, invitations, ownership
    │   ├── projects.ts               # Projects, boards, tasks, labels, attachments
    │   └── productivity.ts           # My Tasks, calendar, search, analytics, workload
    ├── services/
    │   ├── authService.ts
    │   ├── workspaceService.ts
    │   ├── projectAccess.ts          # Shared project access resolution
    │   ├── projectService.ts
    │   ├── taskService.ts
    │   └── productivityService.ts
    └── lib/
        ├── validation.ts             # Shared request schemas
        ├── auth-policy.ts            # Workspace role policies
        ├── project-policy.ts         # Project and board policies
        ├── project-validation.ts
        ├── task-policy.ts
        ├── productivity-policy.ts
        ├── productivity-validation.ts
        ├── cookies.ts                # Session cookie and Origin behavior
        ├── crypto.ts                 # Password/token cryptography
        ├── errors.ts                 # Application errors and centralized handler
        ├── email.ts                  # Resend adapter
        ├── attachment-policy.ts      # Upload validation
        └── attachment-storage.ts     # Cloudinary adapter
```

`drizzle/` is the configured output directory for Drizzle, but **no migration directory or migration history is currently checked in**. `node_modules/` and `dist/` are generated and ignored by Git.

---

## Data model

The Drizzle schema currently defines **19 tables** and five PostgreSQL enum types.

### Identity and sessions

- `users` — identity, optional Firebase UID/password hash, email verification, avatar, and active workspace.
- `auth_sessions` — hashed opaque session tokens, user, remember-me flag, and expiry.
- `password_reset_tokens` — hashed single-use reset tokens.
- `email_verification_tokens` — hashed single-use verification tokens.

### Workspaces and membership

- `workspaces` — top-level collaboration container.
- `workspace_members` — unique user/workspace membership with `owner`, `admin`, or `member` role.
- `workspace_invitations` — email, target role, token hash, status, expiry, and acceptance metadata.

### Projects

- `projects` — workspace-owned project with optional owner, status, color, and dates.
- `project_members` — unique user/project membership.

### Boards and work items

- `board_columns` — ordered project columns with an `isDoneColumn` flag.
- `tasks` — project/column work items with priority, position, dates, creator, and legacy primary assignee.
- `task_assignees` — many-to-many task/user assignment.
- `subtasks` — task-owned checklist items.
- `labels` — project-owned labels with case-insensitive project/name uniqueness.
- `task_labels` — many-to-many task/label assignment.
- `task_attachments` — attachment metadata and Cloudinary storage references.
- `task_dependencies` — directed predecessor-to-successor relationships.

### Planning and preferences

- `project_milestones` — project milestones with target/completion dates.
- `saved_views` — user/workspace-scoped My Tasks configurations stored as JSON text.

Important relationships include:

- A workspace has many members, invitations, projects, and saved views.
- A project belongs to one workspace and has many members, columns, tasks, labels, and milestones.
- A task belongs to one project and current column, and has many assignees, subtasks, labels, attachments, and dependency edges.
- A saved view belongs to one user and one workspace.

See `src/db/schema.ts` for exact foreign keys, cascade rules, indexes, and enum definitions.

---

## API overview

All routes are mounted under `/api` by `server.ts`.

| Prefix/module | Responsibility |
|---|---|
| `/api/health` | PostgreSQL health check |
| `/api/auth` | Session lookup, signup, login, Google auth, logout, password reset, email verification |
| `/api/users` | Current-user profile and password |
| `/api/workspaces` | Workspaces, members, invitations, ownership transfer, and workspace projects |
| `/api/invitations` | Authenticated invitation acceptance |
| `/api/projects` | Project details, members, boards, columns, tasks, milestones, list, and timeline |
| `/api/columns` | Board-column mutations |
| `/api/tasks` | Task details, updates, movement, assignees, labels, subtasks, dependencies, attachments |
| `/api/subtasks` | Subtask updates/deletion |
| `/api/labels` | Project-label updates/deletion |
| `/api/attachments` | Authorized attachment download and deletion |
| `/api/milestones` | Milestone updates/deletion |
| `/api/my-tasks` | Filtered and paginated personal task queries |
| `/api/calendar` | Calendar tasks and milestones |
| `/api/search` | Workspace-scoped global search |
| `/api/analytics` | Workspace analytics |
| `/api/workload` | Team workload |
| `/api/saved-views` | Saved My Tasks views |

Mutating cookie-authenticated routes use `requireSameOrigin`. Protected routes use server-side authentication and workspace/project access checks rather than relying on client-side visibility.

---

## Prerequisites

Before local setup, prepare:

1. **Node.js and npm.** The package does not currently declare an `engines` range. Confirm the runtime against the installed dependency tree; the dependency installation audit reported Firebase packages requesting Node `>=24.12.0` while the verification environment used Node 22.
2. **PostgreSQL.** Required for persistent application data.
3. **A Firebase project** if Google sign-in is needed, including appropriate web-app configuration and server credentials.
4. **Optional Resend and Cloudinary accounts** for email and attachments.
5. A local `.env` file based on `.env.example`.

> **Known install issue:** a normal `npm install` currently fails with `ERESOLVE` because the declared `esbuild ^0.25.0` conflicts with the Vite 8 resolution requesting `esbuild ^0.27.0` or `^0.28.0`. Until this is fixed, `npm install --legacy-peer-deps` may be needed as a temporary workaround. This is not a permanent dependency-management solution.

---

## Environment variables

Only variable **names** are documented here. Never commit real values.

| Name | Required | Purpose |
|---|---|---|
| `APP_URL` | Production/configured | Public application base URL used for email links and expected Origin/cookie behavior. Local development commonly uses `http://localhost:3000`. |
| `DATABASE_URL` | Optional alternative | PostgreSQL connection string used by the runtime pool when present. |
| `SQL_HOST` | Runtime fallback | PostgreSQL host when `DATABASE_URL` is not used. |
| `SQL_USER` | Runtime fallback | PostgreSQL username used by `src/db/index.ts`. |
| `SQL_PASSWORD` | Runtime fallback | PostgreSQL password used by `src/db/index.ts`; keep server-side only. |
| `SQL_DB_NAME` | Runtime fallback | PostgreSQL database name. |
| `SQL_ADMIN_USER` | Drizzle tooling | Username expected by `src/db/drizzle.config.ts`; currently inconsistent with `SQL_USER`. |
| `SQL_ADMIN_PASSWORD` | Drizzle tooling | Password expected by `src/db/drizzle.config.ts`; currently inconsistent with `SQL_PASSWORD`. |
| `RESEND_API_KEY` | Optional | Resend credential for transactional email; server-side only. |
| `EMAIL_FROM` | Optional | Verified sender address for Resend. |
| `CLOUDINARY_CLOUD_NAME` | Optional | Cloudinary cloud name for attachment operations. |
| `CLOUDINARY_API_KEY` | Optional | Cloudinary API key for authenticated attachment operations. |
| `CLOUDINARY_API_SECRET` | Optional | Cloudinary signing secret; must never be exposed to the browser. |
| `PORT` | Optional | HTTP port; defaults to `3000`. |
| `NODE_ENV` | Recommended | Set to `production` for production static hosting and secure-cookie behavior. |
| `DISABLE_HMR` | Optional development | Set to `true` to disable Vite HMR and file watching in constrained environments. |
| `GEMINI_API_KEY` | Currently unused by app source | Declared in `.env.example`, but no current source file invokes the Gemini SDK. Do not treat it as a working AI configuration. |

Firebase web configuration is loaded from `firebase-applet-config.json`. Firebase Admin uses the configured project ID and needs an appropriate Google Application Default Credentials setup in the deployment environment. Do not put Admin SDK private keys in the web configuration, client bundle, README, or source control.

---

## Local development

### 1. Create environment configuration

```bash
cp .env.example .env
```

Fill the values locally. Do not commit `.env`, database passwords, API keys, OAuth secrets, session secrets, tokens, or Firebase Admin private keys.

### 2. Install dependencies

```bash
npm install
```

If the known esbuild/Vite conflict is still present, use the temporary workaround described above, then fix the dependency declarations before treating setup as reproducible.

### 3. Configure PostgreSQL and Firebase

- Create or select a PostgreSQL database.
- Review the database setup section below before applying the schema.
- Configure Firebase web authorized domains and the server-side Firebase Admin credential path appropriate to your environment.

### 4. Start the development server

```bash
npm run dev
```

The server starts `server.ts` with `tsx`, binds to `0.0.0.0`, and uses `PORT` (default `3000`). In non-production mode it also starts Vite middleware for the SPA.

### 5. Verify the health endpoint

After the database is configured:

```text
GET http://localhost:3000/api/health
```

A healthy response requires a successful `SELECT 1` against PostgreSQL. For security, the unhealthy response should be changed to avoid returning raw database error messages.

---

## Database setup

The schema is defined in `src/db/schema.ts`; the runtime pool is in `src/db/index.ts`.

Runtime connection precedence:

1. `DATABASE_URL`, when set.
2. Otherwise `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME`.

The pool currently uses a maximum of 10 connections and a 15-second connection timeout.

### Migration warning

A fresh installation is **not currently turnkey**:

- Drizzle expects `SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD`, while runtime/example configuration uses `SQL_USER` and `SQL_PASSWORD`.
- No migration files or migration directory are checked in.
- There is no package script for generating or applying migrations.
- `src/db/drizzle.config.ts` currently sets `ssl: false`.

Before applying schema changes to production:

1. Align the credential names across runtime, Drizzle configuration, and `.env.example`.
2. Add a reviewed migration-generation and migration-apply workflow.
3. Use TLS with certificate verification appropriate to the database provider.
4. Take a backup and test the migration against a disposable database.
5. Record the migration command and rollback/recovery procedure in the deployment runbook.

---

## Build and production startup

```bash
npm run build
npm run start
```

`npm run build` runs `vite build` and writes the client to `dist/`. `npm run start` runs `tsx server.ts`; set `NODE_ENV=production` for the production static-hosting branch.

Useful scripts:

| Command | Behavior |
|---|---|
| `npm run dev` | Start Express with Vite development middleware |
| `npm run start` | Start the Express server |
| `npm run build` | Build the production frontend |
| `npm run preview` | Run Vite's static preview; not a replacement for the full API process |
| `npm run lint` | Run `tsc --noEmit`; despite the name, this is a typecheck script |
| `npm run clean` | Remove `dist` and `server.js` |

There is no `npm test` script.

---

## Testing and verification

Last verified on **2026-12-27**:

### Server unit and policy tests

```bash
./node_modules/.bin/tsx --test server/lib/*.test.ts
```

Result: **28/28 passed**, 0 failed, 0 skipped.

These tests cover attachment policy, workspace/project/task/productivity policy helpers, and crypto helpers. They do not constitute full API/database integration coverage.

### Frontend utility tests

```bash
./node_modules/.bin/tsx --test src/utils/*.test.ts
```

Result: **21/21 passed**, 0 failed, 0 skipped.

Across the two separate invocations, **49 tests passed**.

### Build and typecheck

- `npm run build`: passed; Vite reported a non-fatal warning about `__dirname` in `vite.config.ts`.
- `npm run lint`: passed (`tsc --noEmit`).

### Not verified by these commands

- Live PostgreSQL migration or production database behavior.
- Firebase Google sign-in or account-linking integration.
- Resend email delivery.
- Cloudinary upload, signed download, or deletion.
- Browser end-to-end workflows.
- Production deployment, proxy, health-check, backup, or rollback behavior.

Before release, add an ephemeral-PostgreSQL integration suite and tests for authentication, authorization, cookies/Origin behavior, invitation races, attachment authorization, and concurrent board updates.

---

## Deployment

The repository-derived production topology is:

```text
HTTPS reverse proxy / managed proxy
              |
              v
Node.js + Express process
  - /api routes
  - static React files from dist/
              |
              +--> PostgreSQL
              +--> Firebase Admin
              +--> Resend (optional)
              +--> Cloudinary (optional)
```

The process listens on `0.0.0.0` using `PORT`, and `server.ts` sets `trust proxy` to `1`.

**Current deployment status is not verifiable from this repository.** Mentions of AI Studio, Cloud Run, Cloud SQL, or a preview iframe in configuration/comments are hints, not evidence of a live deployment. No Dockerfile, deployment pipeline, deployment runbook, or current environment status is checked in.

A production runbook should document:

- Build and deploy commands.
- Supported Node runtime and dependency installation strategy.
- Database migration and backup/rollback steps.
- Secret injection through the hosting provider's secret manager.
- Firebase Admin credential provisioning.
- Reverse-proxy header handling and `APP_URL`.
- Health checks, logs, metrics, alerts, and error redaction.
- Resend/Cloudinary configuration and failure handling.
- Rollback and database recovery procedures.

---

## Security

> **Security status:** Taskora includes several useful controls, but the current repository is not a substitute for a production security review. Do not expose a public deployment until the items below are reviewed and tested.

### Controls implemented in the current code

#### Authentication and sessions

- Passwords are hashed with **scrypt** (`N=16384`, `r=8`, `p=1`) using random salts.
- Session, reset, verification, and invitation tokens are generated with cryptographic randomness.
- Raw session and token values are not stored directly; database records store hashes.
- Session cookies are `HttpOnly` and path-wide.
- Secure mode uses `Secure` cookies and `SameSite=None`; non-secure local mode uses `SameSite=Lax`.
- Default sessions last 24 hours; remember-me sessions last 30 days.
- Password reset tokens expire after one hour, verification tokens after 24 hours, and invitations after seven days.
- Password reset and invitation acceptance use transactions/atomic claims for single-use behavior.
- Password reset invalidates existing sessions; password change revokes other sessions while retaining the current one.
- Google ID tokens are verified server-side with Firebase Admin before Taskora creates its own session.

#### Authorization and request protection

- `requireAuth` resolves a valid, unexpired database session.
- Workspace routes check workspace membership and allowed roles.
- Project services resolve workspace membership, project ownership, and project membership before applying policy.
- Task, label, subtask, dependency, and attachment services repeat project-access checks.
- Assignment and label operations validate project/workspace ownership.
- Mutating cookie-authenticated routes use Origin checks.
- Authentication and sensitive-token routes use rate limiting.
- Zod validates request bodies and query parameters; UUID parameters are parsed and validated.
- JSON request bodies are limited to 256 KB.
- Expected application errors return controlled messages; unexpected errors return a generic response.

#### Upload and browser-facing controls

- Attachment uploads are limited to 10 MB and one file per request.
- Filename traversal/illegal-character handling is applied.
- Allowed MIME types are restricted; binary formats are checked against signatures and text/JSON content is validated.
- Cloudinary uploads use authenticated storage and signed delivery URLs when configured.
- API responses set `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`.
- `X-Powered-By` is disabled.

### Current security debt and required review

| Priority | Location | Issue and recommended action |
|---|---|---|
| High | `src/db/index.ts`, `src/db/drizzle.config.ts` | Non-localhost database connections use `rejectUnauthorized: false`, and Drizzle uses `ssl: false`. Replace this with verified CA-backed TLS or a reviewed, documented exception. |
| High | `server.ts` `/api/health` | The unhealthy response returns the raw database error message. Return a generic response and log details only in protected server logs. |
| High | `package.json` | Normal dependency installation fails due to the esbuild/Vite conflict. Resolve it, pin/review dependency updates, and run `npm audit` before release. |
| Medium | `server.ts`, `server/lib/cookies.ts`, `server/middleware/auth.ts` | `trust proxy` is enabled and Origin allowlisting includes forwarded Host/protocol values. Ensure the proxy strips untrusted client forwarding headers, use a fixed production `APP_URL`, and test forged-header behavior. |
| Medium | `server.ts` | No checked-in global CSP or HSTS policy was found. Add a deliberately designed production header policy. `X-Frame-Options` is intentionally omitted for iframe previews, so production framing must be handled explicitly with an appropriate `frame-ancestors` policy rather than assumed safe. |
| Medium | `server/services/authService.ts` | Email verification is not a hard prerequisite for password login. Decide whether that is intended and test the account-linking rules for existing email accounts. |
| Medium | `server/lib/cookies.ts` | Secure mode uses `SameSite=None`; Origin checks are therefore important. Add integration tests for allowed/denied Origins, cookie attributes, logout, and cross-site mutation attempts. |
| Medium | `server/services/taskService.ts`, `server/services/projectService.ts`, `server/lib/attachment-storage.ts` | Database cascades do not guarantee cleanup of every external Cloudinary object. Add object lifecycle cleanup, orphan reconciliation, and retention tests. |
| Medium | Test suite / deployment configuration | There is no integration test or deployment security gate proving authorization, proxy, cookie, migration, or secret behavior. Add these before public production use. |

### Secret-handling rules

- `.env` and other real environment files must remain untracked.
- Use the hosting provider's secret manager for production credentials.
- Never put database passwords, Resend keys, Cloudinary secrets, Firebase Admin private keys, session secrets, or tokens in frontend code.
- Treat `firebase-applet-config.json` as web configuration, not as a secure location for Admin SDK credentials. Review Firebase API-key restrictions, authorized domains, and project permissions.
- Restrict database credentials to the minimum required privileges.
- Rotate any credential that was accidentally committed or exposed; removing it from the latest file is not enough if it remains in Git history.
- Keep raw tokens out of logs, analytics events, error reports, and support screenshots.
- Do not return provider or database error bodies to clients.

### Production security checklist

- [ ] Fix and verify PostgreSQL TLS certificate validation.
- [ ] Remove raw database errors from `/api/health`.
- [ ] Fix the normal dependency installation path and run dependency audits.
- [ ] Configure HTTPS, HSTS, CSP, and an explicit framing policy.
- [ ] Review `trust proxy`, `X-Forwarded-*`, `APP_URL`, and Origin behavior with the real proxy.
- [ ] Add CSRF/Origin/cookie integration tests.
- [ ] Verify Firebase authorized domains and least-privilege Admin credentials.
- [ ] Decide whether email verification must gate login or sensitive actions.
- [ ] Add authorization tests for every project/task/attachment ID-based route.
- [ ] Add rate-limit tests behind the production proxy.
- [ ] Configure structured logs with secret and token redaction.
- [ ] Test attachment authorization, signed URL expiry, and orphan cleanup.
- [ ] Add database backups, restore tests, and migration rollback procedures.
- [ ] Add CI checks for install, typecheck, unit tests, integration tests, and build.
- [ ] Add a private security-reporting contact before public release.

Do not open a public issue containing exploit details or live credentials. Since no private security contact is currently documented, establish one before announcing a public security reporting process.

---

## Known limitations

- Normal `npm install` has an esbuild/Vite peer-dependency conflict.
- No checked-in migration history or migration package script exists.
- Drizzle and runtime database credential names are inconsistent.
- `npm test` is not defined.
- Analytics range handling is inconsistent: only part of the response is range-scoped, and in-progress detection depends on column-name text.
- Completion analytics use `updatedAt` rather than a dedicated completion timestamp.
- Task number and position generation can race under concurrent writes.
- Broad productivity queries perform substantial in-memory filtering and pagination.
- Activity is a placeholder and real-time collaboration is not implemented.
- Gemini/AI capability is declared but unused by current source.
- Avatar upload is unavailable.
- Email and attachment providers require external configuration and live verification.
- Current deployment status and operational runbook are not present in the repository.
- Database health errors and non-verified database TLS need security fixes before production.

---

## Development guidelines

1. Keep API authorization on the server; client permission flags are presentation hints, not a security boundary.
2. Add Zod validation for new request bodies and query parameters.
3. Use `resolveProjectAccess` and the policy modules for project/task access decisions.
4. Never expose password hashes, raw session tokens, provider secrets, or raw provider responses.
5. Add tests with every security-sensitive route and every schema/migration change.
6. Keep database migrations explicit and review cascade behavior before deleting parent records.
7. Do not describe optional, placeholder, or unverified integrations as live features.
8. Update `README.md` and `TASKORA_PROJECT_OVERVIEW.txt` when architecture, environment variables, deployment, or security behavior changes.
9. Do not commit generated `dist/`, `node_modules/`, logs, local `.env` files, or secrets.

Suggested pull-request checklist:

- [ ] `npm run lint` passes.
- [ ] Relevant unit and integration tests pass.
- [ ] `npm run build` passes.
- [ ] New environment variables are documented by name only.
- [ ] Authorization and input validation are covered by tests.
- [ ] No credentials or sensitive environment values are included.
- [ ] Database migration and rollback impact are documented.
- [ ] Documentation is updated.

---

## Documentation and licensing

- Main developer guide: `README.md`
- Extended project overview: [`TASKORA_PROJECT_OVERVIEW.txt`](./TASKORA_PROJECT_OVERVIEW.txt)
- Environment template: `.env.example`
- Database schema: `src/db/schema.ts`
- API composition root: `server.ts`

No repository-level `LICENSE` file was found during this review. Add an explicit license before distributing the project or accepting external contributions; do not infer licensing from individual source-file headers.

For production use, add a deployment runbook, migration history, CI configuration, integration tests, and a private security-reporting process.
