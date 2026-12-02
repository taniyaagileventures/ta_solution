# Architecture

## Overview

```
Browser ── Next.js (App Router, client components) ──HTTP/JSON + JWT──► Django REST Framework ──► SQLite / PostgreSQL
                                                                              │
                                                                              └── Groq (LLM) via LangGraph agent
```

## Backend (`backend/`)

| App             | Responsibility                                                                               |
| --------------- | -------------------------------------------------------------------------------------------- |
| `accounts`      | Custom `User` (email login), organization registration, login/refresh, `me`, change password |
| `organizations` | `Organization` (tenant), `Membership` (user ↔ org, role), roles catalog, employee management |
| `hiring`        | `JobRequest`, `JobDescription`, the AI job-description agent                                 |

### Multi-tenancy and authorization

- A user belongs to exactly one organization through `Membership`. Every queryset that returns tenant data is filtered
  by the caller's organization, so other tenants' records are simply not found (404).
- Roles: `org_admin`, `ta`, `interviewer`, `employee`. Permission classes (`HasOrganization`, `IsOrgAdmin`,
  `IsAdminOrTA`, `IsTA`) are chosen per view action.
- Authentication is JWT (`djangorestframework-simplejwt`): short-lived access token, refresh token. Tokens are only
  issued after a second factor: sign-in checks email + password, emails a one-time code and issues tokens when it is
  confirmed. Sign-up works the same way, and the organization and admin are created only after the code is verified.
  Codes live in `EmailChallenge` (`apps/accounts/otp.py`): 6 digits, keyed hash only, 10-minute expiry, 5 attempts,
  resend cooldown and send limit. Employees are created with `must_change_password`; `HasOrganization` blocks every
  endpoint except `/auth/me/` and `/auth/change-password/` until they choose their own password. Email goes through
  Django's mail backend (SMTP when `EMAIL_HOST` is set, console otherwise).
- All errors are normalized to `{"detail": str, "errors": {field: [messages]}}` (`config/exceptions.py`); the frontend
  depends on this shape.

### Job description approval workflow (`apps/hiring/services.py`, `emails.py`)

`JobDescription.status`: `draft` -> `pending_approval` (TA submits) -> `approved` or `changes_requested` (admin reviews,
feedback required to request changes) -> `published` (TA, approved only). Each transition is checked server-side and
role-restricted. Submitting emails every active org admin; a decision emails the TA who submitted it. Emails are
best-effort and never fail the action. The dashboards derive their "needs attention" tiles from the status, so no
separate notifications table is needed.

### AI job-description agent (`apps/hiring/jd_agent.py`)

A LangGraph workflow around a Groq chat model:

```
START → draft → review ─┬─ problems and attempts left → draft (revise with the review feedback)
                        └─ otherwise → END
```

- `draft` asks the LLM for a structured `JDDraft` (Pydantic) using every field of the job request.
- `review` is deterministic code, not another LLM call: it checks that every skill and the experience range appear and
  that no salary or benefits were invented.
- At most `MAX_ATTEMPTS` passes run; unresolved issues are returned as `warnings` and shown to the TA.
- The endpoint returns a **draft**; nothing is stored until the TA saves it (`PUT .../job-description/`).
- Failures are mapped to user-safe messages (`JDGenerationError`); the underlying exception is logged server-side.
- Tests use a fake LLM (`apps/hiring/tests/fakes.py`), so they need no network or API key.

### Configuration

Environment-driven (`config/settings.py`). With `DJANGO_DEBUG` off the app refuses to start without
`DJANGO_SECRET_KEY` and enables secure cookies and optional HTTPS redirect/HSTS.

## Frontend

- **Layout**: `src/app` only holds routes. Each `page.tsx` re-exports a page from `src/features/<feature>/`, and the
  two layouts render `AppShell` / `AuthShell` from `src/components/layout`. Features own their pages, components and
  logic; shared primitives live in `src/components` and framework-free helpers in `src/lib`. Features may import from
  `components` and `lib`, never from each other's internals.
- **Routing**: `(auth)` is public and `(app)` requires a session; the shell redirects to `/login`.
- **Session**: `features/auth/auth-provider.tsx` (`AuthProvider`, `useAuth`) keeps the user; `lib/api.ts` stores JWTs in
  `localStorage`, attaches them to requests and refreshes the access token once on a 401.
- **Pages fetch only after `user` is available**, and layouts always render their children, which keeps the static
  shell compatible with `cacheComponents`.
- **UI**: `components/ui` primitives; `components/bento` for dashboard tiles; job request and job description UI in
  `features/job-requests`, employees in `features/employees`.
- **Dashboards**: tiles are clickable; each opens a modal (`features/dashboard/components/modals.tsx`) with the
  underlying data and actions. Job request details and the job-description workflow live in
  `features/job-requests/components/job-request-modal.tsx`.
- **Theme**: CSS variables in `src/app/globals.css`, exposed to Tailwind via `@theme inline`: slate surfaces, a deep navy
  ink for the sidebar and hero panels, and one blue accent. The app is light-only.
