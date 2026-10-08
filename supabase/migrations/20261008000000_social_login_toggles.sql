-- Show/hide the Google and Apple OAuth sign-in buttons on the account page
-- (app/account/page.tsx). 'true' (default) shows them; any other value
-- hides them. Editable via the existing generic App Config UI at /admin —
-- no dedicated admin UI needed.
insert into site_config (key, value, description)
values
  ('google_login_enabled', 'true', 'Show the "Continue with Google" button on the sign-in page. Set to "false" to hide it.'),
  ('apple_login_enabled', 'true', 'Show the "Continue with Apple" button on the sign-in page. Set to "false" to hide it.')
on conflict (key) do nothing;
