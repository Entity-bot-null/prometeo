-- audit_apply_runtime_privileges() takes PUBLIC's EXECUTE off the SECURITY
-- DEFINER functions too. Their own migrations revoked it once, but a backup
-- dumped with --no-privileges (deploy/audit-vps/backup.sh) restores them with
-- PostgreSQL's default, EXECUTE for every role, and these functions delete
-- audit records as their owner. The restore procedure calls this function
-- after its grants (docs/audit/security.md), and the API's boot check reports
-- a definer function every role may run (DatabasePrivilegesService).
CREATE OR REPLACE FUNCTION audit_apply_runtime_privileges(p_role name) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  REVOKE ALL ON FUNCTION audit_purge(uuid, "RetentionClass", timestamptz, text, integer),
    audit_purge_ingest_exceptions(timestamptz, integer), audit_erase_subject(uuid, text, text),
    audit_erase_subject(uuid, text, text, text), audit_delete_events(uuid, uuid, integer),
    audit_finish_application_deletion(uuid), audit_erase_late(uuid) FROM PUBLIC;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = p_role) THEN
    RETURN;
  END IF;
  EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON "audit_events", "event_personal", "event_locations", '
    '"catalog_versions", "catalog_actions", "integrity_seals", "integrity_seal_leaves", "integrity_checkpoints", '
    '"integrity_verifications", "retention_runs", "retention_run_seals", "legal_holds", "legal_hold_releases", '
    '"erasure_runs", "ingest_exceptions", "alert_activities" FROM %I', p_role);
  EXECUTE format('GRANT EXECUTE ON FUNCTION audit_purge(uuid, "RetentionClass", timestamptz, text, integer), '
    'audit_purge_ingest_exceptions(timestamptz, integer), audit_erase_subject(uuid, text, text), '
    'audit_erase_subject(uuid, text, text, text), audit_delete_events(uuid, uuid, integer), '
    'audit_finish_application_deletion(uuid), audit_erase_late(uuid) TO %I', p_role);
END $$;

SELECT audit_apply_runtime_privileges('app_runtime');
