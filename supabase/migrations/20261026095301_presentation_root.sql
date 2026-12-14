-- Additive only — see conversation decision to drop fixed header/body/footer roles and the
-- row_heights preset enum in favor of a single free-form percentage-sized section tree.
ALTER TABLE "presentation_templates" ADD COLUMN "root" jsonb;
