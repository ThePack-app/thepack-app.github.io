# Project Genesis 2.0 — development build 1

Approved direction: everyday communication first, original brand symbol and gradient, ten selectable themes, integrated applications, customizable bottom navigation, desktop rail, orientation-responsive layouts, message styles, context-aware composer, Meet-inspired call controls, communities, profiles, notifications, and optional entertainment.

Build 1 implements the communication-first entry screen, ten theme palettes, account-local saved settings (with previous preference migration), five-position mobile navigation with Chats and Apps retained, three conversation density/roundness options, contextual message composer, desktop department shortcuts and calling visual refinements. The brand logo is still provisional. Existing data, authorization, notification delivery and media engines are unchanged. Manifest identity/start/scope remain unchanged. New icons, community backend, profile backend, integrated routing, onboarding, device tests and actual call tests are not complete. No production changes are authorized until release gates pass.

## Build 2
Integrated same-origin legacy workspaces for allowlisted member apps using the existing iframe (camera/microphone/location remain blocked there, with full-app fallback). Administrative and console routes retain separate handling. Reuses existing group chats, private text channels, and profile tools. Added optional onboarding guide, three mobile navigation presets, profile entry and community entry. The profile and channel database structures already exist; no migration has been applied. True Discord-style role-managed servers, channel permissions, invites, reporting and voice rooms still need a separate backend design and isolated security testing. The gradient profile header is a UI preview, not an uploaded profile banner. No new backend claims.

## Build 3 candidate branding
Original abstract Genesis mark in gradient blue/violet, SVG, 180/192/512 PNG and transparent notification badge. Candidate only, pending brand review. Manifest id, scope and start URL are unchanged; installed app icon updates remain subject to OS/browser approval. The old icon files remain for rollback. Existing push event handling and registration scope are unchanged.

## Build 4
Added explicit installed-app update check (no forced reload during calls), expanded regression coverage to the intro flow, embedded route restrictions, three navigation presets, PNG decoding and unchanged PWA identity. Corrected the narrowest mobile composer to allocate a separate full-width input row. Existing account data and production remain unchanged. No browser is guaranteed to refresh installed launcher icons without user approval.

## Candidate community backend
Draft SQL is intentionally outside the migration directory. It adds new namespaced invite-only server, membership, channel, private-channel ACL, and message tables with RLS, limited column grants, one-use invitations and maintenance/account feature gates. It does not alter existing conversations or profiles. The isolated CI fixture models Auth and existing gate helpers and tests owner, moderator, invited, removed, anonymous and outsider behavior. This is not a deployable production migration yet: review actual gate behavior and invitation limits, moderation/reporting, membership privacy and ACLs, test in a staging Supabase environment, and implement the real server UI/voice features before release. No automatic hosted database migration is configured.

## Build 5 — requested signature palette
The Genesis brand now uses teal #087F83, blue #2859D6, green #15774B, and pink #B83280, with teal/green/blue/pink gradient order. Default Genesis surfaces are muted blue-gray with bright teal accent #5EEAD4. Cobalt, Ocean, Forest and Rose offer dedicated blue, teal, green and pink themes; Rose keeps the previous Sunset preference ID for compatibility. Ten themes remain available. Candidate logo shape and installed-app manifest identity remain unchanged; SVG, PNG, notifications and asset versions updated together. Prior default accents migrate; other custom choices are retained. No production change.

## Build 6 — Messages modernization
Conversation filters, folder picker, new chat/refresh actions, compact recent-message rows with timestamps, pin/favorite/priority labels and unread counts, new-message jump control, attachment/reaction styling. Drafts remain local; async sending preserves newer drafts and attachments and handles unconfirmed send state without automatic resend. Conversation loading ignores stale overlapping snapshots; account generations guard recent-preview refreshes. Removed realtime messages are ignored, selected conversations still render when not visible without marking them read, and premature unread clearing on select was removed. Existing polling and 200-message inbox/preview limits remain. Password change UI now matches signup's 8-character / 72 UTF-8 byte bounds; actual hosted Auth configuration is not changed. No database or production changes.

Messages regression suite exercises real send, history and preview functions with fake data only: newer drafts, failed sends, account generation changes, offline sends, duplicate events, stale polling and recent previews. Browser fixture verifies the compact four-filter inbox and folder selection.

## Build 7 — Connect and Entertainment
Dedicated Pack Connect dialog for call history, device readiness and approved-contact search. Contact selection opens a chat rather than starting media automatically. Existing call signaling and media engines are retained; periodic call statistics no longer overlap if getStats is slow. Mute/camera buttons expose their toggle state. Entertainment has a dedicated, permission-aware catalog; current games and shared media remain intact. Profile entry now includes the existing avatar, availability and an appearance shortcut. These are UI changes, not proof of call quality, background support or full community functionality.

## Build 8 — community workspace candidate
Added an explicitly labeled local server/channel preview with simulated accounts, invite acceptance, server/channel creation, moderator roles, private-channel grants, announcements and messaging. It is in memory only and never reads/writes live accounts. Added a separate candidate staging Data API adapter that refuses the production origin; it is not wired to the running app. Actual Supabase Data API behavior, abuse/rate limits, moderation reports, group voice and profile privacy extensions still require staging tests and development. The earlier SQL permission tests passed in the isolated PostgreSQL fixture; they are not a hosted authorization audit.

## Build 9 — Profile and notification center
Integrated editable nickname, biography, status, existing badges and four banner styles, using the existing pack_profiles table and current authorization. The adapter checks identity before writing, scopes writes to the user's primary key and validates existing limits. The editor refuses to edit until its load succeeds and ignores old responses after closing. No data was edited during development. Existing visibility rules remain; per-field privacy and image banners need a separate migration. Notifications gain recent unread/missed-call/update summaries, refresh and direct sound/settings access; existing push delivery and quiet-hour semantics are retained. Fallback alerts recheck login generation and preview preferences after asynchronous avatar loading. No production deploy or migration.

Profile follow-up: verified actual hosted column grants with read-only metadata queries. INSERT/UPDATE are limited to five editable columns; user_id is server-defaulted and cannot be written. Replaced provisional upsert with scoped update or default-identity insert, checking the returned identity. Added mobile simulated editor save test. No grant changes or live profile writes.

## Build 10 — isolated integration and privacy
Disposable PostgreSQL + PostgREST HTTP test using signed fixture identities, no hosted keys. Real API tests exercise invitation, sender spoofing, channel ACLs, moderation and new default-private profile fields with explicit per-viewer grants. Legacy profile values are unchanged and remain shared under existing rules. Candidate SQL is not a migration; no production access or writes. Bounded 1/5/10 concurrency tests measure only CI fixture performance. Push requests now check session owner and epoch before sending; fallback notifications recheck visibility/permission and use a generic title when previews are off. Hosted delivery still requires real devices.

## Build 11 — staging adapters and notification regression
Candidate private-profile adapter uses owner-scoped writes, server-default ownership, explicit viewer grants and rejects the production origin. HTTP integration tests exercise the actual community and profile adapters against PostgREST through a small test-only client facade. No live profile-sharing UI or hosted migration. Preview preference writes are serialized; notification unit tests exercise stale sessions, login generations, private fallback payloads and suppressed duplicate alerts. Production independently received a coming-soon maintenance update; reconcile that main branch before any release. Existing source version and no-production restriction remain.

## Build 12 — reporting and moderation
Added report reason categories, own-report status, channel-authorized moderator queues, owner member removal and review controls. Reports store a message reference rather than a copy of private content; deleting a message retains its report until the channel is deleted. One report per reporter/message and 20 per hour enforced in the draft DB. Moderators cannot access private-channel reports without channel access. Workspace renderer accepts demo or isolated staging adapters; default entry still opens demo only. Tested through disposable HTTP integration and browser fixtures; no hosted changes. No automated bans, no direct-message surveillance, no platform-wide report inbox yet.

## Build 13 — private profile interface
Separate field editor and viewer for interests, extra biography, status and pronouns. Explicit per-contact grants/revocations and clear-field control. In-app entry is labeled simulated preview, with no real contacts or storage. Renderer can also accept the isolated staging adapter. Legacy profile fields remain shared according to existing policies; do not imply they have become private. Browser and unit tests exercise share and visibility behavior.

## Build 14 — integrated browser and release gates
Added a CI-only browser bridge to exercise real staging adapters and RLS through the disposable HTTP service, with fake accounts and no hosted network requests. Expanded negative moderation cases and concurrent report-limit tests. Added GENESIS-RELEASE-GATE.md with explicit manual/automated gates and rollback planning; no automatic promotion. Final hosted staging, live-device and approval gates remain blocked.

## Build 15 — regression repair and bounded mixed workload
Dev.14 browser-to-HTTP test failed waiting for the invitation. Workspaces now disable interaction during asynchronous rendering, show pending invitations and recheck staging session before reads. Integration test verifies the actual recipient can see the server before switching pages and prints fixture-only DOM on failure. Mixed permitted/denied channel reads and owner message reads tested at 1/5/10/25/50/100 concurrent requests, five rounds each; isolated runner only, not real-user capacity. No production operations.

## Build 16 — maintenance reconciliation
Ported the production coming-soon concept, preview and administrator controls without replacing the existing authentication or RPC gate. Prevented overlapping refreshes and disabled recipient/lock actions when authorization is unknown. Kept the original confirmation phrases and selective notifications. No actual maintenance setting changed. Release still requires approval and hosted verification.

## Build 17 — exact candidate test coverage
Dev.15 HTTP permissions, moderation and 955-request mixed workload succeeded. Browser diagnostics showed correct persisted invitation but mojibake (UTF-8 interpreted as legacy encoding) in the CI bridge. Added explicit UTF-8 headers and HTML charset. Removed the integration workflow path filter on Genesis so every candidate SHA gets the same database/browser checks, including maintenance-only changes. No production changes.

## Build 18 — bounded 500-request benchmark and recovery drill
Benchmark now seeds 300 synthetic messages and exercises 1/5/10/25/50/100/250/500 concurrent requests with bounded rounds (2455 requests total), 10s request timeout, 90s overall budget, abort on failed batch, fixed loopback endpoint, and p50/p95/p99/max latency. Tests include denied private reads. CI performs custom-format dump, restore into a separate fixture database, deterministic row digest comparison and restored RLS/maintenance checks. Production data not exported or touched. Connected organization has two active projects; no new hosted project created. Added backup and rollback runbook.

## Build 19 — default-off backend feature switches
Added candidate-only independent database feature flags for communities and additional private profile fields. Both start disabled; authenticated clients cannot update them. Restrictive RLS policies on all nine candidate tables combine with existing authorization, so enabling does not bypass membership or privacy rules. Fixture-only checks enable flags after verifying default-off behavior; regression tests disable and re-enable on populated data and restored data, verifying independent access and non-destructive rollback. No hosted schema change. The production feature-control mechanism and operator approval remain release gates.

## Build 20 — isolated media regression
Added a local Chromium synthetic camera/mic test with real peer connections and audio/video RTP receipt. Exercises actual preflight, cancellation, capture, mute, camera and dock functions; signaling is local fixture only. Fixed a preflight close/play race and prevented overlapping diagnostic stats requests. Added physical-device test matrix. No production requests, hosted staging or real push delivery; full RC gates remain open.

## Build 21 — worker and installed-app regression
Dev.20 all five CI suites passed at both branch heads. Normalize malformed push payloads, limit actions by event and browser capability, restrict client routing to the worker origin/scope, recover from disappearing windows, and avoid dispatching invalid source IDs. Installation guide uses candidate icon, recognizes webOS and handles rejected native installation prompts. Added isolated worker VM regressions and loopback Chromium/Firefox/WebKit registration and guide tests for both hosting paths. Emulated user agents and standalone mode are not physical-device, native install or live remote push evidence. No hosted changes or deployment.

## Build 22 — notification account isolation
Guard worker preparation, permission completion, repair, disable, logout and notification test against stale owner/login generations. Prevent old initialization from clearing a new pending initialization, reject mismatched cached worker scopes, and recheck identity during notification routing and confirmation. Added isolated session-race regressions. Dev.21 worker tests passed in both repositories; browser matrix and exact dev.22 results must be checked separately. Existing push protocol and database unchanged; no hosted operations.

## Build 23 — browser test harness follow-up
Dev.21 official Chromium Chromebook and Samsung-UA tests passed both hosting paths. Firefox activated the worker but timed out waiting for controller after reload. Remove Playwright page interception from the isolated allowlisted local fixture (which has no hosted configuration or push events), assert that page requests are loopback-only, and test a fresh navigation with explicit scope/controller diagnostics. This is a test-harness hypothesis, not confirmed Firefox repair. Exact candidate results still required.

## Build 24 — candidate release safety
Dev.23 official PWA workflow completed successfully, including all ten browser/path scenarios and account session tests. Added candidate-only main-ref safeguard to official distribution workflow (no main change), offline release invariants and exact-SHA evidence evaluator. Evaluator never marks manual gates or release authorization complete and has no network or deploy behavior. Existing production deployment continues independently. Hosted and device gates remain outstanding.

## Build 25 — community permission and retention audit
Dev.24 static safety suites passed in both repositories. Reject invitations to existing members and remove stale invitations when membership is deleted. Extend real HTTP tests for duplicate invite, removed-user rejoin denial and intentional fresh invitation. Add local catalog audit of all nine RLS tables, restrictive gates, anonymous and identity-column grants, private function privilege/search-path controls, expired invite handling and stale invite cleanup, before and after fixture restore. Account deletion policy remains unresolved: ownership, sender and inviter foreign keys intentionally block unreviewed deletion; do not cascade or erase member content without reviewed retention/ownership transfer and account deletion design. Hosted Auth/session revocation, actual account helpers, legacy tables, real calls and push remain unverified. No production operations.

## Build 26 — isolated database repair
Both dev.25 database jobs stopped at a SQL delimiter syntax error in the new trigger. Correct both delimiters and retain the original security checks. Exact candidate tests still required.

## Build 27 — final audit repair and administrator handoff
Dev.26 original schema, HTTP invitation/moderation regression, browser workspaces and feature switches passed; catalog audit failed because the PL/pgSQL record p shadowed a catalog table alias. Rename both identifiers unambiguously. Add account-retention and free staging gates to evidence policy and provide administrator handoff instructions. No production release or migration authorized.

## Build 28 — final development baseline and tree parity
Dev.27 full recursive comparison found 162 identical files and 24 expected differences (original-only operational tooling/docs, official publishing files and README). Add an offline exact Git tree comparator with a narrow reviewed exception list; differences outside it fail closed, including file mode changes and incomplete trees. Added four regression tests to existing static workflow. Freeze new feature scope; exact candidate CI and external gates remain mandatory. Do not promote or claim RC.1 until they pass.

## Build 29 — messaging usability

- Added a Drafts view, kept Online available in the conversation menu, and turned the home activity counts into shortcuts to their corresponding views.
- Added a Continue chatting panel with unread conversations, drafts and recent messages from approved contacts.
- Refined the inbox, contact cards, conversation header, message groups, empty states and composer layout across desktop and mobile. Message bubbles fit their content, and opening a long chat starts at the latest message. Shared files, search, favorites, location, music and backgrounds are available under Conversation tools.
- Made reply previews open the original message when it is still available to the conversation. Older messages use the existing history paging controls.
- Kept the existing themes, publishing workflow, PWA identity, account data and database schema. This is a development build. The release gates and administrator-controlled maintenance setting still apply.
