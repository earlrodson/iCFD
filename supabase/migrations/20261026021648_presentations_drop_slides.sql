-- Only apply after manually verifying the backfill in the prior migration against real rows
-- (compare `pages` vs `slides` on a few topics) — this is a one-way drop.
ALTER TABLE "presentations" DROP COLUMN "slides";
