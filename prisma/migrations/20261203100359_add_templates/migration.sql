-- CreateTable
CREATE TABLE "templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'page',
    "database_id" UUID,
    "source_page_id" UUID,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "description" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "default_properties" JSONB NOT NULL DEFAULT '{}',
    "blocks_snapshot" JSONB NOT NULL DEFAULT '[]',
    "repeat_interval" TEXT NOT NULL DEFAULT 'none',
    "next_run_at" TIMESTAMPTZ,
    "last_run_at" TIMESTAMPTZ,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "templates_workspace_id_kind_idx" ON "templates"("workspace_id", "kind");

-- CreateIndex
CREATE INDEX "templates_database_id_idx" ON "templates"("database_id");

-- CreateIndex
CREATE INDEX "templates_repeat_interval_next_run_at_idx" ON "templates"("repeat_interval", "next_run_at");

-- AddForeignKey
ALTER TABLE "templates" ADD CONSTRAINT "templates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
