-- Reconstructed record: originally applied directly against the live database in a prior
-- session (not from a committed file), discovered via `supabase db push --dry-run` reporting
-- this version as applied-but-missing-locally. Exact original (incorrect) values were not
-- preserved, so this restates the known-correct final state as an idempotent no-op — it only
-- rewrites the "Split Body" template's root if its body split fractions don't already sum to 100.
UPDATE "presentation_templates"
SET "root" = jsonb_set(
  "root",
  '{children,1,node,children}',
  '[
    {"size": 75, "node": {"id": "body-0", "blocks": [{"id": "body-0", "kind": "text", "required": false}]}},
    {"size": 25, "node": {"id": "body-1", "blocks": [{"id": "body-1", "kind": "text", "required": false}]}}
  ]'::jsonb
)
WHERE "name" = 'Split Body'
  AND (
    (("root" -> 'children' -> 1 -> 'node' -> 'children' -> 0 ->> 'size')::numeric
     + ("root" -> 'children' -> 1 -> 'node' -> 'children' -> 1 ->> 'size')::numeric) IS DISTINCT FROM 100
  );
