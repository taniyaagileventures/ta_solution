# Contributing

## Workflow

1. Branch from `master`: `feat/<topic>`, `fix/<topic>` or `chore/<topic>`.
2. Keep changes focused; one concern per pull request.
3. Make sure the checks below pass locally, then open a pull request using the template.
4. CI must be green before merging.

## Commit messages

Short imperative subject (≤ 72 chars), e.g. `Add job description endpoints`, with a body explaining _why_ when it
is not obvious. Do not mix refactors with behaviour changes in one commit.

## Checks

```powershell
# frontend
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build

# backend (from backend/)
ruff check .
ruff format --check .
python manage.py makemigrations --check --dry-run
python manage.py test
```

Run `npm run format` and `ruff format .` to fix formatting.

## Conventions

### Frontend

- Code lives under `src/`. Routes in `src/app` stay thin; pages, components and logic for a feature go in
  `src/features/<feature>/` (components in `components/`). `@/components/ui` holds generic primitives, and a feature
  never imports another feature's internals.
- Shared, framework-free helpers go in `src/lib/` and should have a unit test next to them (`*.test.ts`).
- API calls go through `src/lib/api.ts`; never call `fetch` directly from components. Display labels for API enum
  values come from `src/lib/labels.ts`.
- Tailwind utility classes only; theme tokens live in `src/app/globals.css`. Use the semantic tokens (`bg-brand`,
  `text-muted`, `bg-surface-muted`, …) rather than raw colors.
- Read `node_modules/next/dist/docs/` before relying on Next.js APIs (see `AGENTS.md`).

### Backend

- Each Django app owns its models, serializers, views, URLs and tests (`apps/<app>/tests/`). Business rules go in
  `services.py`, not in views.
- Every queryset that returns tenant data is filtered by the caller's organization; add a cross-tenant test for any
  new endpoint.
- Permissions are explicit per action. Errors use the shape produced by `config/exceptions.py`.
- Schema changes need a committed migration (`makemigrations --check` runs in CI).
- Configuration comes from environment variables via `config/settings.py`; never hard-code secrets.

## Secrets

`.env` files are git-ignored. Only `*.env.example` files are committed, and they must never contain real keys.
