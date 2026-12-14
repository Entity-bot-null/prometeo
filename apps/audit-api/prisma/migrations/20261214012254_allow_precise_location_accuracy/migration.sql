-- A precise position (coordinate_decimals = 5, with consent to the precise
-- position) keeps the accuracy its device reported, 1 m at best. The check
-- written before precise positions existed refused anything under 1 km, so
-- every event with a precise position failed at ingestion. An approximate
-- position still claims 1 km at least.
SET lock_timeout = '5s';
ALTER TABLE "event_locations" DROP CONSTRAINT "event_locations_check";
-- NOT VALID: no scan under the lock. The next migration validates it.
-- contract: looser than the check it replaces, which every stored row and every write of the previous release meet
ALTER TABLE "event_locations" ADD CONSTRAINT "event_locations_check" CHECK (
    octet_length("salt") = 16
    AND "accuracy_m" BETWEEN 1 AND 100000
    AND ("coordinate_decimals" = 5 OR "accuracy_m" >= 1000)
    AND "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180) NOT VALID;
