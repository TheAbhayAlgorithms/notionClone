-- DropIndex
DROP INDEX "pages_title_trgm_idx";

-- AlterTable
ALTER TABLE "pages" ADD COLUMN     "is_restricted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "share_links" ADD COLUMN     "allow_duplicate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allow_search_index" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "created_by" UUID,
ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "permission_audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_email" TEXT,
    "target_user_id" UUID,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "permission_audit_logs_page_id_created_at_idx" ON "permission_audit_logs"("page_id", "created_at");

-- CreateIndex
CREATE INDEX "permission_audit_logs_workspace_id_created_at_idx" ON "permission_audit_logs"("workspace_id", "created_at");
