ALTER TABLE "presentations" ADD COLUMN "pages" jsonb;

-- Backfill every existing row: {heading, bullets}[] -> [{template_id, content: {heading, bullets}}]
-- using the seeded "Title + Bullets" template from the prior migration, so existing presentations
-- render identically once the admin UI/viewer switch to reading `pages`.
UPDATE "presentations"
SET "pages" = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'template_id', '00000000-0000-4000-8000-000000000001',
      'content', jsonb_build_object('heading', slide->'heading', 'bullets', slide->'bullets')
    )
  )
  FROM jsonb_array_elements("slides") AS slide
);

ALTER TABLE "presentations" ALTER COLUMN "pages" SET NOT NULL;

-- "slides" is intentionally kept (not dropped) until the backfill above is manually verified
-- against real rows — see the follow-up drop migration.
