-- Backfill every template's `sections`/`row_heights` from its existing fixed `layout`, so existing
-- templates render identically once the editor/viewer switch to reading `sections`. Leaf ids are
-- deterministic ('header'/'body'/'footer', plus 'body-left'/'body-right' for two-column) — the
-- default template ('00000000-0000-4000-8000-000000000001', layout 'title-bullets') backfills to
-- exactly the fixed 3-row shape (header=text required, body=bullets required, footer=text not
-- required) that tools/generate-presentation.ts is pinned to target, with no separate re-seed needed.
UPDATE "presentation_templates" SET
  "row_heights" = 'equal',
  "sections" = CASE "layout"
    WHEN 'title-only' THEN jsonb_build_object(
      'header', jsonb_build_object('id', 'header', 'kind', 'text', 'required', true, 'default_style', "default_style"),
      'body',   jsonb_build_object('id', 'body', 'kind', 'text', 'required', false),
      'footer', jsonb_build_object('id', 'footer', 'kind', 'text', 'required', false)
    )
    WHEN 'title-bullets' THEN jsonb_build_object(
      'header', jsonb_build_object('id', 'header', 'kind', 'text', 'required', true, 'default_style', "default_style"),
      'body',   jsonb_build_object('id', 'body', 'kind', 'bullets', 'required', true),
      'footer', jsonb_build_object('id', 'footer', 'kind', 'text', 'required', false)
    )
    WHEN 'title-body' THEN jsonb_build_object(
      'header', jsonb_build_object('id', 'header', 'kind', 'text', 'required', true, 'default_style', "default_style"),
      'body',   jsonb_build_object('id', 'body', 'kind', 'text', 'required', true),
      'footer', jsonb_build_object('id', 'footer', 'kind', 'text', 'required', false)
    )
    WHEN 'two-column' THEN jsonb_build_object(
      'header', jsonb_build_object('id', 'header', 'kind', 'text', 'required', true, 'default_style', "default_style"),
      'body',   jsonb_build_object(
                  'id', 'body', 'direction', 'row',
                  'children', jsonb_build_array(
                    jsonb_build_object('size', '1/2', 'node', jsonb_build_object('id', 'body-left', 'kind', 'bullets', 'required', false)),
                    jsonb_build_object('size', '1/2', 'node', jsonb_build_object('id', 'body-right', 'kind', 'text', 'required', false))
                  )
                ),
      'footer', jsonb_build_object('id', 'footer', 'kind', 'text', 'required', false)
    )
    WHEN 'full-image' THEN jsonb_build_object(
      'header', jsonb_build_object('id', 'header', 'kind', 'text', 'required', false, 'default_style', "default_style"),
      'body',   jsonb_build_object('id', 'body', 'kind', 'image', 'required', true),
      'footer', jsonb_build_object('id', 'footer', 'kind', 'text', 'required', false)
    )
    WHEN 'quote' THEN jsonb_build_object(
      'header', jsonb_build_object('id', 'header', 'kind', 'text', 'required', false, 'default_style', "default_style"),
      'body',   jsonb_build_object('id', 'body', 'kind', 'quote', 'required', true),
      'footer', jsonb_build_object('id', 'footer', 'kind', 'text', 'required', false)
    )
  END;

ALTER TABLE "presentation_templates" ALTER COLUMN "sections" SET NOT NULL;
ALTER TABLE "presentation_templates" ALTER COLUMN "row_heights" SET NOT NULL;

-- Backfill presentations.pages[].leaves from each page's existing flat `content`, keyed by the
-- referencing template's layout (joined per page element, since different pages in the same
-- presentation can reference different templates). `content` is kept (not stripped) until the
-- follow-up drop migration, same verify-then-drop pattern as `slides -> pages`.
UPDATE "presentations" p
SET "pages" = (
  SELECT COALESCE(
    jsonb_agg(
      page || jsonb_build_object('leaves',
        CASE COALESCE(t."layout", 'title-bullets')
          WHEN 'title-only' THEN jsonb_build_object(
            'header', jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'heading', '')))
          )
          WHEN 'title-bullets' THEN jsonb_build_object(
            'header', jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'heading', ''))),
            'body',   jsonb_build_object('content', jsonb_build_object('kind', 'bullets', 'items', COALESCE(page -> 'content' -> 'bullets', '[]'::jsonb)))
          )
          WHEN 'title-body' THEN jsonb_build_object(
            'header', jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'heading', ''))),
            'body',   jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'body', '')))
          )
          WHEN 'two-column' THEN jsonb_build_object(
            'header',     jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'heading', ''))),
            'body-left',  jsonb_build_object('content', jsonb_build_object('kind', 'bullets', 'items', COALESCE(page -> 'content' -> 'bullets', '[]'::jsonb))),
            'body-right', jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'body', '')))
          )
          WHEN 'full-image' THEN jsonb_build_object(
            'header', jsonb_build_object('content', jsonb_build_object('kind', 'text', 'value', COALESCE(page -> 'content' ->> 'heading', ''))),
            'body',   jsonb_build_object('content', jsonb_build_object('kind', 'image', 'url', COALESCE(page -> 'content' ->> 'image_url', '')))
          )
          WHEN 'quote' THEN jsonb_build_object(
            'body', jsonb_build_object('content', jsonb_build_object(
              'kind', 'quote',
              'text', COALESCE(page -> 'content' ->> 'quote', ''),
              'attribution', COALESCE(page -> 'content' ->> 'attribution', '')
            ))
          )
        END
      )
    ),
    '[]'::jsonb
  )
  FROM jsonb_array_elements(p."pages") AS page
  LEFT JOIN "presentation_templates" t ON t."id" = (page ->> 'template_id')::uuid
)
WHERE jsonb_array_length(p."pages") > 0;
