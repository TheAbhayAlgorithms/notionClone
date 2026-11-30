# NotionClone

An all-in-one workspace app (notes, docs, wikis, databases, and tasks) built with Next.js App Router, TypeScript, Tailwind CSS, Prisma, and PostgreSQL.

## Prerequisites

- Node.js 20+
- pnpm 10+
- Docker (for PostgreSQL and MinIO)

## Setup

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

3. **Start PostgreSQL and MinIO**

   ```bash
   docker compose up -d
   ```

   MinIO Console will be available at `http://localhost:9001` (`minioadmin` / `minioadmin`).

4. **Run database migrations and seed**

   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```

5. **Start the development server**

   ```bash
   pnpm dev
   ```

   Open `http://localhost:3000`.

## Scripts

- `pnpm dev` — Start Next.js development server
- `pnpm build` — Production build
- `pnpm lint` — Run ESLint
- `pnpm typecheck` — Run TypeScript type checking
- `pnpm test` — Run Vitest unit tests
- `pnpm e2e` — Run Playwright end-to-end tests
- `pnpm db:generate` — Generate Prisma Client
- `pnpm db:migrate` — Run Prisma migrations
- `pnpm db:seed` — Seed demo user and workspace
