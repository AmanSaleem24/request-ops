-- Prisma does not model PostgreSQL CHECK constraints; keep these invariants
-- in a SQL migration alongside the schema's NOT NULL, enum, and FK rules.
ALTER TABLE "Request" ADD CONSTRAINT "Request_required_text_check"
  CHECK (btrim("name") <> '' AND btrim("phone") <> '' AND btrim("city") <> '' AND btrim("area") <> '');

ALTER TABLE "Provider" ADD CONSTRAINT "Provider_required_text_check"
  CHECK (btrim("name") <> '' AND btrim("phone") <> '' AND btrim("city") <> '' AND btrim("area") <> '');

ALTER TABLE "StatusEvent" ADD CONSTRAINT "StatusEvent_distinct_status_check"
  CHECK ("fromStatus" IS NULL OR "fromStatus" <> "toStatus");
