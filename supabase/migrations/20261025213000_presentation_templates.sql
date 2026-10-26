CREATE TABLE "presentation_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL UNIQUE,
  "layout" text NOT NULL CHECK (layout IN ('title-only', 'title-bullets', 'title-body', 'two-column', 'full-image', 'quote')),
  "default_style" jsonb NOT NULL DEFAULT '{}',
  "created_by" uuid REFERENCES "admins"("user_id"),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE "presentation_templates" ENABLE ROW LEVEL SECURITY;

-- Unlike presentations (viewable by cfd-member admins once published), templates are only ever
-- read to resolve a page's layout in the admin authoring UI and the (admin-only) viewer — never
-- shown to a wider audience, so SELECT is admin-gated too, not split into a separate public policy.
CREATE POLICY "admins can manage presentation templates" ON "presentation_templates"
  FOR ALL
  USING (EXISTS (SELECT 1 FROM "admins" WHERE "admins"."user_id" = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM "admins" WHERE "admins"."user_id" = auth.uid()));

-- Fixed id (not gen_random_uuid()) so the follow-up migration's backfill can reference this row
-- by constant without needing a cross-statement RETURNING.
INSERT INTO "presentation_templates" ("id", "name", "layout", "default_style")
VALUES ('00000000-0000-4000-8000-000000000001', 'Title + Bullets', 'title-bullets', '{}');
