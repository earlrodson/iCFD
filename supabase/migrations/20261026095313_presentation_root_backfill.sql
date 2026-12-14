-- Backfill every template's `root` from its existing `sections` (header/body/footer object) +
-- `row_heights` preset. A row whose preset collapsed it to 0% is dropped entirely rather than
-- carried over as a hidden 0%-wide child (the new model has no concept of a hidden row — a
-- single visible section is represented directly, not wrapped in a split). Pages need no
-- change: leaf ids (header/body/footer/body-left/body-right) are preserved as-is.
UPDATE "presentation_templates" SET
  "root" = CASE "row_heights"
    WHEN 'header-only' THEN "sections" -> 'header'
    WHEN 'body-only' THEN "sections" -> 'body'
    WHEN 'footer-only' THEN "sections" -> 'footer'
    WHEN 'header-body' THEN jsonb_build_object(
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 35, 'node', "sections" -> 'header'),
        jsonb_build_object('size', 65, 'node', "sections" -> 'body')
      )
    )
    WHEN 'body-footer' THEN jsonb_build_object(
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 65, 'node', "sections" -> 'body'),
        jsonb_build_object('size', 35, 'node', "sections" -> 'footer')
      )
    )
    WHEN 'header-footer' THEN jsonb_build_object(
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 50, 'node', "sections" -> 'header'),
        jsonb_build_object('size', 50, 'node', "sections" -> 'footer')
      )
    )
    WHEN 'large-header' THEN jsonb_build_object(
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 50, 'node', "sections" -> 'header'),
        jsonb_build_object('size', 25, 'node', "sections" -> 'body'),
        jsonb_build_object('size', 25, 'node', "sections" -> 'footer')
      )
    )
    WHEN 'large-body' THEN jsonb_build_object(
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 20, 'node', "sections" -> 'header'),
        jsonb_build_object('size', 60, 'node', "sections" -> 'body'),
        jsonb_build_object('size', 20, 'node', "sections" -> 'footer')
      )
    )
    WHEN 'large-footer' THEN jsonb_build_object(
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 25, 'node', "sections" -> 'header'),
        jsonb_build_object('size', 25, 'node', "sections" -> 'body'),
        jsonb_build_object('size', 50, 'node', "sections" -> 'footer')
      )
    )
    ELSE jsonb_build_object( -- 'equal' and any other/legacy value
      'id', 'root', 'direction', 'column', 'children', jsonb_build_array(
        jsonb_build_object('size', 33, 'node', "sections" -> 'header'),
        jsonb_build_object('size', 34, 'node', "sections" -> 'body'),
        jsonb_build_object('size', 33, 'node', "sections" -> 'footer')
      )
    )
  END;

ALTER TABLE "presentation_templates" ALTER COLUMN "root" SET NOT NULL;
