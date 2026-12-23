# NotionClone

All-in-one collaborative workspace app (notes, docs, wikis, databases, and tasks) built with Next.js App Router, TipTap, Hocuspocus, Prisma, and PostgreSQL.

## Key Features

- **Collaborative Rich-Text Editor**: TipTap v3 + Yjs + Hocuspocus WebSocket server (`npm run realtime`) with offline `y-indexeddb` persistence.
- **Databases, Tables & Kanban**: `@tanstack/react-table`, `@tanstack/react-virtual`, and `@dnd-kit` drag-and-drop.
- **Auth & Background Jobs**: Auth.js v5 (`next-auth`), `pg-boss` job queue, and S3-compatible file storage (`@aws-sdk/client-s3`).
- **Import/Export**: ZIP (`jszip`) and CSV (`papaparse`) support.

## Tech Stack

- **Framework**: Next.js 16.4 (App Router), React 19, TypeScript 5, Tailwind CSS v4
- **Editor & Realtime**: TipTap v3, Yjs, Hocuspocus
- **Database & Storage**: PostgreSQL, Prisma 6, S3/MinIO, `pg-boss`
- **Testing & Quality**: Vitest, Playwright, ESLint, Prettier

## Prerequisites

- Node.js 20+ and `pnpm` (`pnpm@12.16.1`)
- Docker (for PostgreSQL and MinIO via `docker-compose.yml`)

## Installation & Running

```bash
git clone https://github.com/TheAbhayAlgorithms/notionClone.git
cd notionClone
pnpm install
cp .env.example .env
docker compose up -d
pnpm db:migrate
pnpm db:seed
pnpm dev
```

In a separate terminal, start the Hocuspocus realtime server:

```bash
pnpm realtime
```

Available scripts in `package.json`:

- `pnpm dev` / `pnpm build` / `pnpm start` — Next.js dev, Prisma generate + build, and start
- `pnpm realtime` — Start Hocuspocus WebSocket server (`src/server/realtime/hocuspocus-server.ts`)
- `pnpm lint` / `pnpm typecheck` / `pnpm format:check` — Quality checks
- `pnpm test` / `pnpm e2e` — Vitest unit tests and Playwright E2E tests
- `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:seed` — Prisma commands

## Environment Variables

See `.env.example` (`DATABASE_URL`, `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_REALTIME_URL`, `REALTIME_PORT`, `AUTH_SECRET`, `AUTH_URL`, `AUTH_TRUST_HOST`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `EMAIL_*`, `RESEND_API_KEY`, `S3_*`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_DISABLED`, `SENTRY_DSN`, `VIRUS_SCAN_WEBHOOK_URL`).

## Tests

```bash
pnpm test
pnpm e2e
```

## Folder Structure

```text
.
├── docs/                 # Architecture and setup docs
├── e2e/                  # Playwright end-to-end tests
├── extensions/           # Editor/workspace extensions
├── mobile/               # Mobile client/config
├── prisma/               # Prisma schema and seed
├── src/                  # Next.js app, TipTap editor, Hocuspocus server, S3 client
├── docker-compose.yml    # Local PostgreSQL & MinIO containers
└── .env.example          # Environment variable template
```

## Design Decisions & Known Limitations

- **Dev-only routes**: `/api/dev/magic-link` is disabled in production (`NODE_ENV === "production"`).
- **Default S3 credentials**: `src/server/s3.ts` defaults to `minioadmin`/`minioadmin` for local Docker MinIO; override in production.

## Contributing

1. Fork the repository and create a feature branch.
2. Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` before opening a pull request.
