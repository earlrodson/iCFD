-- Additive only — see docs/specifications/presentation-modular-section-templates.md.
-- Nullable until the backfill migration populates every row and sets NOT NULL, mirroring the
-- `slides -> pages` precedent (20261025213000/213100/213200).
ALTER TABLE "presentation_templates" ADD COLUMN "sections" jsonb;
ALTER TABLE "presentation_templates" ADD COLUMN "row_heights" text;
