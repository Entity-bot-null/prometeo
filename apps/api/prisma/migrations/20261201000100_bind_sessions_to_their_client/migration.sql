-- sessions is written by every sign-in, renewal and logout: never wait long
-- for its lock (docs/database.md#safe-migrations).
SET lock_timeout = '5s';

-- The client each session belongs to (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
-- a refresh token works only for the client that started its family.
-- CreateEnum
CREATE TYPE "SessionClient" AS ENUM ('browser', 'mobile');

-- Required, without a default: every session names its client, none is
-- guessed.
-- contract: ships with the identity baseline in the template's first release; no release before it ever wrote sessions, so no running version inserts rows without the column and the table is empty
-- AlterTable
ALTER TABLE "sessions" ADD COLUMN "client" "SessionClient" NOT NULL;
