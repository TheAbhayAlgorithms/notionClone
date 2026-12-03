-- AlterTable
ALTER TABLE "page_versions" ADD COLUMN     "reason" TEXT NOT NULL DEFAULT 'auto';

-- AlterTable
ALTER TABLE "workspaces" ADD COLUMN     "version_retention_days" INTEGER NOT NULL DEFAULT 30;

-- CreateIndex
CREATE INDEX "page_versions_page_id_created_at_idx" ON "page_versions"("page_id", "created_at");
