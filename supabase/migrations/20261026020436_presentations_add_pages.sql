ALTER TABLE "presentations" ADD COLUMN "pages" jsonb;

-- Backfill every existing row: {heading, bullets}[] -> [{template_id, content: {heading, bullets}}]
-- using the seeded "Title + Bullets" template from the prior migration, so existing presentations
-- render identically once the admin UI/viewer switch to reading `pages`.
UPDATE "presentations"
SET "pages" = (
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'template_id', '00000000-0000-4000-8000-000000000001',
        'content', jsonb_build_object('heading', slide->'heading', 'bullets', slide->'bullets')
      )
    ),
    '[]'::jsonb
  )
  FROM jsonb_array_elements("slides") AS slide
);

ALTER TABLE "presentations" ALTER COLUMN "pages" SET NOT NULL;

-- "slides" is intentionally kept (not dropped) until the backfill above is manually verified
-- against real rows — see the follow-up drop migration. Dropping its NOT NULL now (rather than
-- waiting for that drop migration) so that in the meantime the app — which only ever writes
-- `pages` from here on — can still INSERT a brand-new presentations row without violating a
-- constraint on a column it no longer populates.
ALTER TABLE "presentations" ALTER COLUMN "slides" DROP NOT NULL;
