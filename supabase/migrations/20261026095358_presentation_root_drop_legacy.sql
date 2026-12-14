-- Only apply after manually verifying the backfill in the prior migration against real rows
-- (compare `root` vs `sections`/`row_heights`) — this is a one-way drop.
ALTER TABLE "presentation_templates" DROP COLUMN "sections";
ALTER TABLE "presentation_templates" DROP COLUMN "row_heights";
