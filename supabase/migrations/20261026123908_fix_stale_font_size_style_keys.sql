-- Reconstructed record: originally applied directly against the live database in a prior
-- session (not from a committed file), discovered via `supabase db push --dry-run` reporting
-- this version as applied-but-missing-locally. Renames any leftover `font_size`/`fontSize` style
-- keys (pre-dating the `font_size_px` rename in lib/presentations/types.ts) to `font_size_px`
-- inside presentation_templates.root and presentations.pages. Idempotent no-op if no stale keys
-- remain (verified clean on the live database when this file was reconstructed).

CREATE OR REPLACE FUNCTION pg_temp.rename_style_key(node jsonb) RETURNS jsonb AS $$
DECLARE
  result jsonb := node;
  stale_key text;
  stale_value jsonb;
BEGIN
  IF jsonb_typeof(node) = 'object' THEN
    IF node ? 'style' AND jsonb_typeof(node -> 'style') = 'object' THEN
      FOREACH stale_key IN ARRAY ARRAY['font_size', 'fontSize'] LOOP
        IF (node -> 'style') ? stale_key THEN
          stale_value := node -> 'style' -> stale_key;
          result := jsonb_set(
            result,
            '{style}',
            ((result -> 'style') - stale_key) || jsonb_build_object('font_size_px', stale_value)
          );
        END IF;
      END LOOP;
    END IF;
    SELECT jsonb_object_agg(key, pg_temp.rename_style_key(value))
    INTO result
    FROM jsonb_each(result);
  ELSIF jsonb_typeof(node) = 'array' THEN
    SELECT COALESCE(jsonb_agg(pg_temp.rename_style_key(elem)), '[]'::jsonb)
    INTO result
    FROM jsonb_array_elements(node) AS elem;
  END IF;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

UPDATE "presentation_templates"
SET "root" = pg_temp.rename_style_key("root")
WHERE "root"::text ILIKE '%fontSize%' OR "root"::text ILIKE '%"font_size"%';

UPDATE "presentations"
SET "pages" = pg_temp.rename_style_key("pages")
WHERE "pages"::text ILIKE '%fontSize%' OR "pages"::text ILIKE '%"font_size"%';

DROP FUNCTION pg_temp.rename_style_key(jsonb);
