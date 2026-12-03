-- CreateIndex
CREATE INDEX "pages_workspace_id_database_id_is_archived_position_id_idx" ON "pages"("workspace_id", "database_id", "is_archived", "position", "id");
