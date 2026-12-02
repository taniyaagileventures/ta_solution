# TA Solution

Organization setup, role management, job requests and AI-assisted job descriptions. The frontend is **Next.js**
(App Router, React 19, Tailwind CSS 4); the backend is **Django REST Framework** with JWT authentication.

## Features

- **Organization setup** — anyone can create an organization and becomes its Organization Admin, after verifying
  their email with a one-time code (nothing is created until the code is confirmed).
- **Roles** — Organization Admin, Talent Acquisition (TA), Interviewer, Employee.
- **Employees** — the Organization Admin adds employees, assigns roles, edits details and deactivates or reactivates
  accounts. New employees receive an email with their sign-in email and a temporary password, and must choose
  their own password the first time they sign in.
- **Job description approval** — TA sends the final job description to the Organization Admin (who is emailed). The
  admin approves it or sends feedback (TA is emailed and sees it on their dashboard). Only approved descriptions can be
  published, ready for the career portal. Editing an approved or published description requires approval again.
- **Multi-factor sign-in** — after the email and password are accepted, a one-time code is emailed and must be
  entered before a session starts.
- **Job requests** — the Organization Admin raises and edits job requests using the Job Requisition Form minimum fields
  (13 required fields plus an optional salary range and benefits). Talent Acquisition can view every request.
- **Job descriptions** — TA opens a request and creates its job description manually, or with an AI agent
  (LangGraph + Groq) that drafts it from every input on the request, reviews its own draft for accuracy and revises
  it. Drafts are editable before saving.
- **Dashboards** — bento-style dashboards for the Organization Admin and TA; every card opens a modal with the data
  and actions behind it.
- **Multi-tenant** — every API call is scoped to the caller's organization.

## Repository layout

```
.
├── src/
│   ├── app/                Next.js routes (App Router): thin files that render a feature page or shell
│   │   ├── (auth)/         login, register
│   │   └── (app)/          authenticated area: dashboard, job-requests, employees, roles, settings
│   ├── features/           one folder per feature: pages, components and logic
│   │   ├── auth/           session provider, login/register pages, OTP and forced password-change screens
│   │   ├── dashboard/      admin and TA bento dashboards and their modals
│   │   ├── employees/      employees page and add/edit modals
│   │   ├── job-requests/   list, form, request modal, job description editor and approval workflow
│   │   └── roles/ settings/
│   ├── components/
│   │   ├── ui/             design-system primitives (Button, Modal, form fields, badges, …)
│   │   ├── bento/          bento grid and tiles used by the dashboards
│   │   └── layout/         app shell, auth shell, logo
│   └── lib/                API client, shared types, formatting and label helpers (+ unit tests)
├── backend/
│   ├── config/             Django settings, URLs, API error handler
│   └── apps/
│       ├── accounts/       users, registration, login, password change
│       ├── organizations/  organizations, memberships, roles, employees
│       └── hiring/         job requests, job descriptions, approval workflow (services.py), AI agent (jd_agent.py)
├── docs/                   architecture notes
└── .github/                CI workflow, pull request template
```

## Getting started

### Prerequisites

- Node.js 22 (see `.nvmrc`) and npm
- Python 3.12

### Backend — http://localhost:8000

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env      # then edit as needed
python manage.py migrate
python manage.py runserver
```

SQLite is used by default. To use PostgreSQL, set the `DB_*` variables.

### Frontend — http://localhost:3000

```powershell
npm install
npm run dev
```

## Configuration

Backend variables live in `backend/.env` (loaded automatically; real environment variables win). Copy
`backend/.env.example` as a starting point.

| Variable                                                                                                    | Default                   | Purpose                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| `DJANGO_SECRET_KEY`                                                                                         | insecure dev key          | **Required when `DJANGO_DEBUG` is off**                                                      |
| `DJANGO_DEBUG`                                                                                              | `1`                       | Set to `0` in production                                                                     |
| `DJANGO_ALLOWED_HOSTS`                                                                                      | `localhost,127.0.0.1`     | Comma-separated hosts                                                                        |
| `CORS_ALLOWED_ORIGINS`                                                                                      | local frontend origins    | Comma-separated origins                                                                      |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`                                                   | unset (SQLite)            | Set `DB_NAME` to switch to PostgreSQL                                                        |
| `GROQ_API_KEY`                                                                                              | unset                     | Enables AI job-description generation                                                        |
| `GROQ_MODEL`                                                                                                | `llama-3.3-70b-versatile` | Groq model used by the agent                                                                 |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` | unset (console)           | Sender account for OTP and welcome emails. Unset = emails are printed in the backend console |
| `FRONTEND_URL`                                                                                              | `http://localhost:3000`   | Sign-in link used in the employee welcome email                                              |
| `OTP_TTL_SECONDS`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_SENDS`                       | `600`, `5`, `30`, `5`     | One-time code limits                                                                         |
| `LOG_LEVEL`                                                                                                 | `INFO`                    | Root log level                                                                               |
| `DJANGO_SSL_REDIRECT`, `DJANGO_HSTS_SECONDS`, `DJANGO_BEHIND_PROXY`                                         | off / `0` / off           | Production HTTPS hardening (only applied when not DEBUG)                                     |

Frontend: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000/api`); see `.env.example`.

## Development

| Task             | Command                                                           |
| ---------------- | ----------------------------------------------------------------- |
| Lint             | `npm run lint` · `cd backend && ruff check .`                     |
| Format           | `npm run format` · `cd backend && ruff format .`                  |
| Type-check       | `npm run typecheck`                                               |
| Frontend tests   | `npm test` (watch mode: `npm run test:watch`)                     |
| Backend tests    | `cd backend && python manage.py test`                             |
| Production build | `npm run build`                                                   |
| Migrations check | `cd backend && python manage.py makemigrations --check --dry-run` |

CI (`.github/workflows/ci.yml`) runs all of the above on every pull request. See [CONTRIBUTING.md](CONTRIBUTING.md)
for conventions and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit together.

## API

| Method              | Path                                                                      | Who                                |
| ------------------- | ------------------------------------------------------------------------- | ---------------------------------- |
| POST                | `/api/auth/register-organization/`, `.../verify/`, `.../resend/`          | Public (email code, then org)      |
| POST                | `/api/auth/login/`, `/api/auth/login/verify/`, `/api/auth/login/resend/`  | Public (password, then email code) |
| POST                | `/api/auth/refresh/`                                                      | Public                             |
| GET                 | `/api/auth/me/`                                                           | Any member                         |
| POST                | `/api/auth/change-password/`                                              | Any member                         |
| GET, PATCH          | `/api/organization/`                                                      | Org Admin only                     |
| GET                 | `/api/roles/`                                                             | Org Admin only                     |
| GET                 | `/api/employees/` (`?q=&role=&status=`)                                   | Org Admin only                     |
| POST, PATCH, DELETE | `/api/employees/`, `/api/employees/<id>/`                                 | Org Admin (DELETE deactivates)     |
| POST                | `/api/job-requests/`                                                      | Org Admin                          |
| PATCH, PUT          | `/api/job-requests/<id>/`                                                 | Org Admin                          |
| GET                 | `/api/job-requests/`, `/api/job-requests/<id>/`, `/api/job-request-form/` | Org Admin, TA                      |
| GET                 | `/api/job-requests/<id>/job-description/`                                 | Org Admin, TA                      |
| PUT                 | `/api/job-requests/<id>/job-description/` (create or replace)             | TA                                 |
| POST                | `/api/job-requests/<id>/job-description/generate/` (AI draft, not saved)  | TA                                 |
| POST                | `/api/job-requests/<id>/job-description/submit/` (send for approval)      | TA                                 |
| POST                | `/api/job-requests/<id>/job-description/approve/`, `.../request-changes/` | Org Admin                          |
| POST                | `/api/job-requests/<id>/job-description/publish/` (approved only)         | TA                                 |

Errors are always returned as `{"detail": "...", "errors": {"field": ["..."]}}`.

Rules: an admin cannot change their own role or deactivate themselves, so an organization always keeps an admin.
