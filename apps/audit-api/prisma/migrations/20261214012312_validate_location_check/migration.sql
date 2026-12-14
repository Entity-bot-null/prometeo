-- Its own transaction, after the check was added NOT VALID: the scan locks
-- neither reads nor writes of the table.
ALTER TABLE "event_locations" VALIDATE CONSTRAINT "event_locations_check";
