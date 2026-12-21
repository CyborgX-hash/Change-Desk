-- Allow least-privilege app role to delete unapproved document versions & their dependent unapproved comparison runs/changes
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'change_desk_app') THEN
    GRANT DELETE ON TABLE "document_versions" TO change_desk_app;
    GRANT DELETE ON TABLE "comparison_runs" TO change_desk_app;
    GRANT DELETE ON TABLE "changes" TO change_desk_app;
    GRANT DELETE ON TABLE "change_evidence" TO change_desk_app;
    GRANT DELETE ON TABLE "review_decisions" TO change_desk_app;
    GRANT DELETE ON TABLE "notifications" TO change_desk_app;
  END IF;
END $$;
