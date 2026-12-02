# TA Solution

Organization setup and role management, built with **Next.js** (frontend) and **Django REST Framework** (backend).

## What's included

- **Organization setup** — anyone can create an organization; they become its Organization Admin.
- **Roles** — Organization Admin, Talent Acquisition (TA), Interviewer, Employee.
- **Employees** — the Organization Admin adds employees to their organization, assigns roles, edits details, and deactivates/reactivates accounts.
- **Job requests** — the Organization Admin raises (and can edit) a job request using the Job Requisition Form minimum fields: 13 required fields plus optional salary range and benefits. Talent Acquisition can view every request in the organization.
- Multi-tenant: every API call is scoped to the caller's organization.

## Run the backend (http://localhost:8000)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py makemigrations accounts organizations
python manage.py migrate
python manage.py runserver
```

SQLite is used by default. To use PostgreSQL, set the `DB_*` variables (see `backend/.env.example`).

## Run the frontend (http://localhost:3000)

```powershell
npm install
npm run dev
```

The API URL defaults to `http://localhost:8000/api`; override it with `NEXT_PUBLIC_API_URL`.

## API

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/auth/register-organization/` | Public |
| POST | `/api/auth/login/`, `/api/auth/refresh/` | Public |
| GET | `/api/auth/me/` | Any member |
| POST | `/api/auth/change-password/` | Any member |
| GET, PATCH | `/api/organization/` | Org Admin only |
| GET | `/api/roles/` | Any member (per-role employee counts are returned to Org Admin only) |
| GET | `/api/employees/` (`?q=&role=&status=`) | Any member (non-admins see active employees only) |
| POST | `/api/job-requests/` | Org Admin |
| PATCH, PUT | `/api/job-requests/<id>/` | Org Admin |
| GET | `/api/job-requests/`, `/api/job-requests/<id>/`, `/api/job-request-form/` | Org Admin, TA |
| POST, PATCH, DELETE | `/api/employees/` , `/api/employees/<id>/` | Org Admin (DELETE deactivates) |

Rules: an admin cannot change their own role or deactivate themselves, so an organization always keeps an admin. New employees receive a one-time temporary password that the admin shares with them.
