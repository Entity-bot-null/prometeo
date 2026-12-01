-- The identity baseline of Prometeo: the schema the app template's migrations
-- (20261003050918_init to 20261026193200_keep_link_copies_of_invitations)
-- built, without the example feature (items), squashed into one migration for
-- a new template. Prisma's statements first, then what Prisma does not
-- generate: the CHECK constraints that keep each table's invariants for every
-- writer, and the migration history's rights.

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('member', 'admin');

-- CreateEnum
CREATE TYPE "MailKind" AS ENUM ('test', 'password_reset', 'password_changed', 'sign_up_confirmation', 'sign_up_existing', 'email_change_confirmation', 'email_change_existing', 'email_changed', 'invitation', 'account_deleted');

-- CreateEnum
CREATE TYPE "MailStatus" AS ENUM ('pending', 'sending', 'sent', 'failed', 'expired');

-- CreateEnum
CREATE TYPE "AccountTokenPurpose" AS ENUM ('password_reset', 'email_change', 'email_revert');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('ios', 'android');

-- CreateEnum
CREATE TYPE "PushTokenKind" AS ENUM ('expo');

-- CreateEnum
CREATE TYPE "PushKind" AS ENUM ('password_changed');

-- CreateEnum
CREATE TYPE "PushStatus" AS ENUM ('pending', 'sending', 'sent', 'delivered', 'failed', 'expired');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'member',
    "security_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "family_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "rotated" BOOLEAN NOT NULL DEFAULT false,
    "replaced_by_id" UUID,
    "superseded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_messages" (
    "id" UUID NOT NULL,
    "kind" "MailKind" NOT NULL,
    "status" "MailStatus" NOT NULL DEFAULT 'pending',
    "recipient" TEXT,
    "recipient_hash" TEXT NOT NULL,
    "user_id" UUID,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "dedupe_key" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claim_id" UUID,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_until" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "sent_at" TIMESTAMPTZ(3),
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mail_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "AccountTokenPurpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "security_version" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "target_email" TEXT,
    "mail_message_id" UUID,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sign_ups" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "token_hash" TEXT,
    "earlier_token_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expires_at" TIMESTAMPTZ(3),
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sign_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "invited_by_id" UUID,
    "token_hash" TEXT,
    "earlier_token_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "installation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "push_token" TEXT NOT NULL,
    "kind" "PushTokenKind" NOT NULL DEFAULT 'expo',
    "platform" "DevicePlatform" NOT NULL,
    "app_version" TEXT,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_messages" (
    "id" UUID NOT NULL,
    "kind" "PushKind" NOT NULL,
    "status" "PushStatus" NOT NULL DEFAULT 'pending',
    "user_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_until" TIMESTAMPTZ(3),
    "ticket_id" TEXT,
    "receipt_check_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "sent_at" TIMESTAMPTZ(3),
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "push_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_replaced_by_id_key" ON "sessions"("replaced_by_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_family_id_idx" ON "sessions"("family_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "mail_messages_dedupe_key_key" ON "mail_messages"("dedupe_key");

-- CreateIndex
CREATE INDEX "mail_messages_status_next_attempt_at_idx" ON "mail_messages"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "mail_messages_recipient_hash_created_at_idx" ON "mail_messages"("recipient_hash", "created_at");

-- CreateIndex
CREATE INDEX "mail_messages_created_at_idx" ON "mail_messages"("created_at");

-- CreateIndex
CREATE INDEX "mail_messages_user_id_idx" ON "mail_messages"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "account_tokens_token_hash_key" ON "account_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "account_tokens_user_id_purpose_idx" ON "account_tokens"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "account_tokens_expires_at_idx" ON "account_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "sign_ups_email_key" ON "sign_ups"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sign_ups_token_hash_key" ON "sign_ups"("token_hash");

-- CreateIndex
CREATE INDEX "sign_ups_created_at_idx" ON "sign_ups"("created_at");

-- CreateIndex
CREATE INDEX "sign_ups_earlier_token_hashes_idx" ON "sign_ups" USING GIN ("earlier_token_hashes");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_email_key" ON "invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_created_at_idx" ON "invitations"("created_at");

-- CreateIndex
CREATE INDEX "invitations_earlier_token_hashes_idx" ON "invitations" USING GIN ("earlier_token_hashes");

-- CreateIndex
CREATE INDEX "invitations_invited_by_id_idx" ON "invitations"("invited_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_installation_id_key" ON "devices"("installation_id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_push_token_key" ON "devices"("push_token");

-- CreateIndex
CREATE INDEX "devices_user_id_idx" ON "devices"("user_id");

-- CreateIndex
CREATE INDEX "devices_last_seen_at_idx" ON "devices"("last_seen_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_messages_ticket_id_key" ON "push_messages"("ticket_id");

-- CreateIndex
CREATE INDEX "push_messages_status_next_attempt_at_idx" ON "push_messages"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "push_messages_status_receipt_check_at_idx" ON "push_messages"("status", "receipt_check_at");

-- CreateIndex
CREATE INDEX "push_messages_created_at_idx" ON "push_messages"("created_at");

-- CreateIndex
CREATE INDEX "push_messages_user_id_idx" ON "push_messages"("user_id");

-- CreateIndex
CREATE INDEX "push_messages_device_id_idx" ON "push_messages"("device_id");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Users and one-time tokens (schema.prisma: User.securityVersion, AccountToken).
ALTER TABLE "users" ADD CONSTRAINT "users_security_version_check" CHECK ("security_version" >= 0);
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_token_hash_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_security_version_check" CHECK ("security_version" >= 0);
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_expiry_check" CHECK ("expires_at" > "created_at");
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_used_check" CHECK ("used_at" IS NULL OR "used_at" >= "created_at");
-- Exactly the email tokens name a target address. Compared as text, as the
-- migration that added those purposes had to.
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_target_email_check"
  CHECK (("purpose"::text IN ('email_change', 'email_revert')) = ("target_email" IS NOT NULL));

-- The outbox's invariants, enforced for every writer (schema.prisma, MailMessage).
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_attempts_check" CHECK ("attempts" >= 0);
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_recipient_hash_check" CHECK ("recipient_hash" ~ '^[0-9a-f]{64}$');
-- A claimed message always has a lease, so a crashed worker's claim ends.
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_sending_lease_check" CHECK ("status" <> 'sending' OR "locked_until" IS NOT NULL);
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_sent_at_check" CHECK (("status" = 'sent') = ("sent_at" IS NOT NULL));
-- The address is kept only while it may be needed: a message still to send
-- has it, a sent or dropped one never does (a failed one keeps it for a retry
-- until the retention sweep clears it).
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_recipient_check" CHECK (
    ("status" IN ('pending', 'sending') AND "recipient" IS NOT NULL)
    OR ("status" IN ('sent', 'expired') AND "recipient" IS NULL)
    OR "status" = 'failed'
);

-- What the code guarantees, kept by the database too: a token is a SHA-256 in
-- hex, sent links have an expiry and unsent ones none, attempts count up.
ALTER TABLE "sign_ups" ADD CONSTRAINT "sign_ups_token_hash_check"
  CHECK ("token_hash" IS NULL OR "token_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "sign_ups" ADD CONSTRAINT "sign_ups_token_expiry_check"
  CHECK (("token_hash" IS NULL) = ("expires_at" IS NULL));
ALTER TABLE "sign_ups" ADD CONSTRAINT "sign_ups_failed_attempts_check"
  CHECK ("failed_attempts" >= 0);
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_token_hash_check"
  CHECK ("token_hash" IS NULL OR "token_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_token_expiry_check"
  CHECK (("token_hash" IS NULL) = ("expires_at" IS NULL));

-- The push outbox's and the devices' invariants, enforced for every writer
-- (schema.prisma, Device and PushMessage).
ALTER TABLE "devices" ADD CONSTRAINT "devices_push_token_check" CHECK (
    "kind" <> 'expo' OR "push_token" ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$'
);
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_attempts_check" CHECK ("attempts" >= 0);
-- A claimed notification always has a lease, so a crashed worker's claim ends.
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_sending_lease_check" CHECK ("status" <> 'sending' OR "locked_until" IS NOT NULL);
-- Not handed to the push service yet: no ticket, no send time.
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_unsent_check" CHECK (
    "status" NOT IN ('pending', 'sending') OR ("ticket_id" IS NULL AND "sent_at" IS NULL)
);
-- Handed over: its ticket and when it was sent; a sent one also when its
-- receipt is read.
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_sent_check" CHECK (
    "status" NOT IN ('sent', 'delivered') OR ("ticket_id" IS NOT NULL AND "sent_at" IS NOT NULL)
);
ALTER TABLE "push_messages" ADD CONSTRAINT "push_messages_receipt_check" CHECK ("status" <> 'sent' OR "receipt_check_at" IS NOT NULL);

-- The migration history is the migrator's alone. The runtime role gets read
-- and write rights on every table the migrator creates, through default
-- privileges (deploy/vps/db-init.sh, infra/terraform/digitalocean/database/roles.sql),
-- and Prisma creates _prisma_migrations as the migrator: the API could then
-- mark a migration as applied (the next deployment would skip it), delete
-- the history or rewrite a checksum. Every role but the table's owner loses
-- its rights on it; nothing to do where none has any (development and CI
-- connect as the owner). No schema change: the application is unaffected.
--
-- `prisma migrate dev` replays every migration on an empty shadow database,
-- which has no _prisma_migrations: there the block does nothing.
DO $$
DECLARE
  grantee regrole;
BEGIN
  IF to_regclass('"_prisma_migrations"') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'REVOKE ALL ON TABLE "_prisma_migrations" FROM PUBLIC';
  FOR grantee IN
    SELECT DISTINCT acl.grantee::regrole
    FROM pg_class AS c, aclexplode(c.relacl) AS acl
    WHERE c.oid = to_regclass('"_prisma_migrations"')
      AND acl.grantee <> c.relowner
      AND acl.grantee <> 0
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE "_prisma_migrations" FROM %s', grantee);
  END LOOP;
END
$$;
