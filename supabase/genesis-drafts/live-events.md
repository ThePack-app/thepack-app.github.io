# Live Events

Open **My account & tools → Live Events** (under **Account** on Chromebook). The active Pack owner alone can preview and send a themed reveal to up to five current contacts. A contact receives an in-app invitation only if they have enabled **Receive Live Event invitations**. An invitation is never played automatically and expires after 15 minutes. There is no device notification, audio, or screen-sharing. One send per minute; up to three pending invitations per recipient. Expired rows are pruned on subsequent launches.

Deploy `supabase/genesis-drafts/live-events.sql` on the shared Pack Supabase project before publishing either frontend. The feature stays hidden if its backend is unavailable. For emergency disable, revoke EXECUTE on the public and private `pack_live_event(text,boolean,uuid[],text,text,uuid)` functions from `authenticated`; leave recipient preferences intact. The SQL uses the existing verified developer owner/session and contact access rules.

Tests: run `node tests/pack-live-event-db.cjs` with `@electric-sql/pglite` installed in an isolated test workspace; run `node tests/pack-live-event-ui.cjs` with `playwright` and `@sparticuz/chromium`. The browser test uses synthetic accounts and no production contact data.
