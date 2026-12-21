-- DropForeignKey
ALTER TABLE "change_evidence" DROP CONSTRAINT "change_evidence_change_id_fkey";

-- DropForeignKey
ALTER TABLE "change_evidence" DROP CONSTRAINT "change_evidence_source_version_id_fkey";

-- DropForeignKey
ALTER TABLE "changes" DROP CONSTRAINT "changes_comparison_run_id_fkey";

-- DropForeignKey
ALTER TABLE "changes" DROP CONSTRAINT "changes_document_id_fkey";

-- DropForeignKey
ALTER TABLE "changes" DROP CONSTRAINT "changes_from_version_id_fkey";

-- DropForeignKey
ALTER TABLE "changes" DROP CONSTRAINT "changes_project_id_fkey";

-- DropForeignKey
ALTER TABLE "changes" DROP CONSTRAINT "changes_to_version_id_fkey";

-- DropForeignKey
ALTER TABLE "comparison_runs" DROP CONSTRAINT "comparison_runs_document_id_fkey";

-- DropForeignKey
ALTER TABLE "comparison_runs" DROP CONSTRAINT "comparison_runs_from_version_id_fkey";

-- DropForeignKey
ALTER TABLE "comparison_runs" DROP CONSTRAINT "comparison_runs_initiated_by_id_fkey";

-- DropForeignKey
ALTER TABLE "comparison_runs" DROP CONSTRAINT "comparison_runs_to_version_id_fkey";

-- DropForeignKey
ALTER TABLE "document_versions" DROP CONSTRAINT "document_versions_document_id_fkey";

-- DropForeignKey
ALTER TABLE "document_versions" DROP CONSTRAINT "document_versions_project_id_fkey";

-- DropForeignKey
ALTER TABLE "document_versions" DROP CONSTRAINT "document_versions_uploaded_by_id_fkey";

-- DropForeignKey
ALTER TABLE "documents" DROP CONSTRAINT "documents_project_id_fkey";

-- DropForeignKey
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_change_id_fkey";

-- DropForeignKey
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_recipient_user_id_fkey";

-- DropForeignKey
ALTER TABLE "projects" DROP CONSTRAINT "projects_created_by_id_fkey";

-- DropForeignKey
ALTER TABLE "review_decisions" DROP CONSTRAINT "review_decisions_change_id_fkey";

-- DropForeignKey
ALTER TABLE "review_decisions" DROP CONSTRAINT "review_decisions_reviewer_id_fkey";

-- DropIndex
DROP INDEX "changes_organisation_id_project_id_idx";

-- DropIndex
DROP INDEX "changes_organisation_id_status_created_at_idx";

-- DropIndex
DROP INDEX "comparison_runs_organisation_id_document_id_created_at_idx";

-- DropIndex
DROP INDEX "document_versions_organisation_id_document_id_version_numbe_idx";

-- DropIndex
DROP INDEX "documents_organisation_id_project_id_idx";

-- DropIndex
DROP INDEX "notifications_organisation_id_recipient_user_id_is_read_cre_idx";

-- DropIndex
DROP INDEX "projects_organisation_id_created_at_idx";

-- DropIndex
DROP INDEX "review_decisions_organisation_id_change_id_created_at_idx";

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT,
    "outcome" TEXT NOT NULL,
    "ip_address" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_logs_organisation_id_created_at_idx" ON "audit_logs"("organisation_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_organisation_id_action_created_at_idx" ON "audit_logs"("organisation_id", "action", "created_at" DESC);

-- CreateIndex
CREATE INDEX "changes_organisation_id_status_flagged_for_manual_review_cr_idx" ON "changes"("organisation_id", "status", "flagged_for_manual_review", "created_at" DESC);

-- CreateIndex
CREATE INDEX "changes_organisation_id_status_latest_reviewed_at_idx" ON "changes"("organisation_id", "status", "latest_reviewed_at" DESC);

-- CreateIndex
CREATE INDEX "changes_organisation_id_project_id_status_idx" ON "changes"("organisation_id", "project_id", "status");

-- CreateIndex
CREATE INDEX "changes_affected_departments_idx" ON "changes" USING GIN ("affected_departments");

-- CreateIndex
CREATE UNIQUE INDEX "changes_organisation_id_id_key" ON "changes"("organisation_id", "id");

-- CreateIndex
CREATE INDEX "comparison_runs_organisation_id_document_id_created_at_idx" ON "comparison_runs"("organisation_id", "document_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "comparison_runs_organisation_id_id_key" ON "comparison_runs"("organisation_id", "id");

-- CreateIndex
CREATE INDEX "document_versions_organisation_id_document_id_version_numbe_idx" ON "document_versions"("organisation_id", "document_id", "version_number" DESC);

-- CreateIndex
CREATE INDEX "document_versions_organisation_id_created_at_idx" ON "document_versions"("organisation_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_organisation_id_id_key" ON "document_versions"("organisation_id", "id");

-- CreateIndex
CREATE INDEX "documents_organisation_id_project_id_created_at_idx" ON "documents"("organisation_id", "project_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "documents_organisation_id_id_key" ON "documents"("organisation_id", "id");

-- CreateIndex
CREATE INDEX "notifications_organisation_id_recipient_user_id_is_read_cre_idx" ON "notifications"("organisation_id", "recipient_user_id", "is_read", "created_at" DESC, "id");

-- CreateIndex
CREATE INDEX "notifications_organisation_id_recipient_user_id_created_at__idx" ON "notifications"("organisation_id", "recipient_user_id", "created_at" DESC, "id");

-- CreateIndex
CREATE INDEX "projects_organisation_id_created_at_id_idx" ON "projects"("organisation_id", "created_at" DESC, "id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_organisation_id_id_key" ON "projects"("organisation_id", "id");

-- CreateIndex
CREATE INDEX "review_decisions_organisation_id_change_id_created_at_idx" ON "review_decisions"("organisation_id", "change_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "review_decisions_organisation_id_created_at_id_idx" ON "review_decisions"("organisation_id", "created_at" DESC, "id");

-- CreateIndex
CREATE UNIQUE INDEX "users_organisation_id_id_key" ON "users"("organisation_id", "id");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_organisation_id_created_by_id_fkey" FOREIGN KEY ("organisation_id", "created_by_id") REFERENCES "users"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organisation_id_project_id_fkey" FOREIGN KEY ("organisation_id", "project_id") REFERENCES "projects"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_organisation_id_document_id_fkey" FOREIGN KEY ("organisation_id", "document_id") REFERENCES "documents"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_organisation_id_project_id_fkey" FOREIGN KEY ("organisation_id", "project_id") REFERENCES "projects"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_organisation_id_uploaded_by_id_fkey" FOREIGN KEY ("organisation_id", "uploaded_by_id") REFERENCES "users"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_runs" ADD CONSTRAINT "comparison_runs_organisation_id_document_id_fkey" FOREIGN KEY ("organisation_id", "document_id") REFERENCES "documents"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_runs" ADD CONSTRAINT "comparison_runs_organisation_id_from_version_id_fkey" FOREIGN KEY ("organisation_id", "from_version_id") REFERENCES "document_versions"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_runs" ADD CONSTRAINT "comparison_runs_organisation_id_to_version_id_fkey" FOREIGN KEY ("organisation_id", "to_version_id") REFERENCES "document_versions"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_runs" ADD CONSTRAINT "comparison_runs_organisation_id_initiated_by_id_fkey" FOREIGN KEY ("organisation_id", "initiated_by_id") REFERENCES "users"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_organisation_id_project_id_fkey" FOREIGN KEY ("organisation_id", "project_id") REFERENCES "projects"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_organisation_id_document_id_fkey" FOREIGN KEY ("organisation_id", "document_id") REFERENCES "documents"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_organisation_id_from_version_id_fkey" FOREIGN KEY ("organisation_id", "from_version_id") REFERENCES "document_versions"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_organisation_id_to_version_id_fkey" FOREIGN KEY ("organisation_id", "to_version_id") REFERENCES "document_versions"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_organisation_id_comparison_run_id_fkey" FOREIGN KEY ("organisation_id", "comparison_run_id") REFERENCES "comparison_runs"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_evidence" ADD CONSTRAINT "change_evidence_organisation_id_change_id_fkey" FOREIGN KEY ("organisation_id", "change_id") REFERENCES "changes"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_evidence" ADD CONSTRAINT "change_evidence_organisation_id_source_version_id_fkey" FOREIGN KEY ("organisation_id", "source_version_id") REFERENCES "document_versions"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_organisation_id_change_id_fkey" FOREIGN KEY ("organisation_id", "change_id") REFERENCES "changes"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_organisation_id_reviewer_id_fkey" FOREIGN KEY ("organisation_id", "reviewer_id") REFERENCES "users"("organisation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organisation_id_recipient_user_id_fkey" FOREIGN KEY ("organisation_id", "recipient_user_id") REFERENCES "users"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organisation_id_change_id_fkey" FOREIGN KEY ("organisation_id", "change_id") REFERENCES "changes"("organisation_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- =============================================================================
-- MULTI-TENANT ROW-LEVEL SECURITY (RLS) & LEAST-PRIVILEGE ENFORCEMENT
-- =============================================================================

-- 1. Enable and FORCE RLS on organisations and all tenant-owned tables
ALTER TABLE "organisations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organisations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON "organisations";
CREATE POLICY "tenant_isolation" ON "organisations"
  USING ("id" = NULLIF(current_setting('app.current_organisation_id', true), '')::uuid)
  WITH CHECK ("id" = NULLIF(current_setting('app.current_organisation_id', true), '')::uuid);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'projects',
    'documents',
    'document_versions',
    'comparison_runs',
    'changes',
    'change_evidence',
    'review_decisions',
    'notifications',
    'audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (organisation_id = NULLIF(current_setting(''app.current_organisation_id'', true), '''')::uuid)
         WITH CHECK (organisation_id = NULLIF(current_setting(''app.current_organisation_id'', true), '''')::uuid);',
      tbl
    );
  END LOOP;
END $$;

-- 2. SECURITY DEFINER auth lookup functions (safe pre-tenant authentication)
CREATE OR REPLACE FUNCTION auth_lookup_user_by_email(p_email TEXT)
RETURNS TABLE (
  id UUID,
  organisation_id UUID,
  email TEXT,
  password_hash TEXT,
  full_name TEXT,
  role "Role",
  is_active BOOLEAN,
  organisation_name TEXT,
  organisation_slug TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    u.id,
    u.organisation_id,
    u.email,
    u.password_hash,
    u.full_name,
    u.role,
    u.is_active,
    o.name AS organisation_name,
    o.slug AS organisation_slug
  FROM users u
  INNER JOIN organisations o ON o.id = u.organisation_id
  WHERE u.email = lower(trim(p_email))
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION auth_lookup_user_by_id(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  organisation_id UUID,
  email TEXT,
  full_name TEXT,
  role "Role",
  is_active BOOLEAN,
  organisation_name TEXT,
  organisation_slug TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    u.id,
    u.organisation_id,
    u.email,
    u.full_name,
    u.role,
    u.is_active,
    o.name AS organisation_name,
    o.slug AS organisation_slug
  FROM users u
  INNER JOIN organisations o ON o.id = u.organisation_id
  WHERE u.id = p_user_id
  LIMIT 1;
$$;

-- 3. Least-privilege permissions for application role (change_desk_app)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'change_desk_app') THEN
    REVOKE ALL ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public TO change_desk_app;

    GRANT SELECT ON TABLE "organisations" TO change_desk_app;
    GRANT SELECT ON TABLE "users" TO change_desk_app;
    GRANT SELECT, INSERT, UPDATE ON TABLE "projects" TO change_desk_app;
    GRANT SELECT, INSERT, UPDATE ON TABLE "documents" TO change_desk_app;
    GRANT SELECT, INSERT ON TABLE "document_versions" TO change_desk_app;
    GRANT SELECT, INSERT, UPDATE ON TABLE "comparison_runs" TO change_desk_app;
    GRANT SELECT, INSERT, UPDATE ON TABLE "changes" TO change_desk_app;
    GRANT SELECT, INSERT ON TABLE "change_evidence" TO change_desk_app;
    GRANT SELECT, INSERT ON TABLE "review_decisions" TO change_desk_app;
    GRANT SELECT, INSERT, UPDATE ON TABLE "notifications" TO change_desk_app;
    GRANT SELECT, INSERT ON TABLE "audit_logs" TO change_desk_app;

    REVOKE ALL ON FUNCTION auth_lookup_user_by_email(TEXT) FROM PUBLIC;
    REVOKE ALL ON FUNCTION auth_lookup_user_by_id(UUID) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION auth_lookup_user_by_email(TEXT) TO change_desk_app;
    GRANT EXECUTE ON FUNCTION auth_lookup_user_by_id(UUID) TO change_desk_app;
  END IF;
END $$;
