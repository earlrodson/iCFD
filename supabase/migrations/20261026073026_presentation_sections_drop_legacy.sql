-- Only apply after manually verifying the backfill in the prior migration against real rows
-- (compare `sections`/`leaves` vs `layout`/`content` on a few rows) — this is a one-way drop.
ALTER TABLE "presentation_templates" DROP COLUMN "layout";
ALTER TABLE "presentation_templates" DROP COLUMN "default_style";

UPDATE "presentations" p
SET "pages" = (
  SELECT COALESCE(jsonb_agg(page - 'content'), '[]'::jsonb)
  FROM jsonb_array_elements(p."pages") AS page
)
WHERE jsonb_array_length(p."pages") > 0;
