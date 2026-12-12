-- audit-connector 0.2.0 (pnpm connector add or update; docs/audit/connection-guide.md)
-- What Prisma's schema does not express for the tables this version adds.
-- Connector 0.4.0 dropped audit_push_tokens: an install or an update to 0.4.0
-- or later, which has no such table, skips it.
DO $$
BEGIN
  IF to_regclass('"audit_push_tokens"') IS NOT NULL THEN
    ALTER TABLE "audit_push_tokens" ADD CONSTRAINT "audit_push_tokens_platform_check" CHECK ("platform" IN ('ios', 'android'));
  END IF;
END
$$;
-- audit-connector:end
