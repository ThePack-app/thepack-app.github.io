# Genesis backup, restoration and rollback runbook (draft)
Status: no production backup created, no production migration or release approved.

## Isolated automated exercise
CI uses disposable PostgreSQL, not hosted Supabase. It creates a custom-format pg_dump, restores to a new database in the same temporary cluster (roles already exist), compares all nine Genesis tables plus fake Auth users by row count and deterministic digest, then checks restored RLS, anonymous grants and maintenance behavior. The dump never leaves the runner; deletion is automatic. This does not test hosted Auth, Storage objects, secrets, extensions or recovery timing.

## Before any production release
1. Verify current free plan and quotas and both production main SHA/deployment IDs. Record active maintenance state and selected notification recipients without changing them. Confirm explicit authorization to release.
2. Use a trusted private environment to follow https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/platform/migrating-within-supabase for logical exports. Verify current CLI syntax using its help and the actual target project; do not paste credentials into chat, public GitHub or browser source. Keep encrypted backups outside public repos.
3. Include schema, roles/grants, data, Auth user/session migration considerations, storage bucket configuration AND actual object bytes, function code and securely managed configuration. A database dump does not contain Storage object bytes. Inventory what cannot be exported. Record checksums, row counts and recovery time. Test restore into an isolated environment without connecting to production.
4. Prepare explicit reviewed additive migration order, server-side feature flags default OFF, RLS and API grants; verify legacy users can continue to use the existing app. Candidate SQL in genesis-drafts is not production migration history.
5. Create rollback refs from the then-current production SHA in each repository and record Pages deployment status. Verify the exact RC tests in both repositories. Reconcile the maintenance screen; don't automatically unlock the service.
6. If release is later approved, deploy backend with feature disabled first, then both frontends, smoke-test and enable only after approval. No destructive migration or forced restore.
7. If problems occur, disable new feature access, restore compatible code from the recorded refs using reviewed revert commits, verify both deployments and backend permissions. Preserve messages and changes made after release. Use backup restoration only as a separately approved incident recovery, never blindly overwrite live data.

## Free staging constraint
The connected organization has two active projects, connecthub and Boron OS. Supabase free allowance is two active projects; no third project, paid branching, pausing or reuse of Boron OS was authorized. Continue isolated CI and require a dedicated approved free staging slot for full hosted Auth/Realtime/Storage/device validation.

## Candidate feature switch design (dev.19)
`supabase/genesis-drafts/feature-gates.sql` adds two default-off flags in a non-exposed schema and restrictive RLS to the nine new tables. Changes require database owner privileges, not browser or member access. CI verifies independent shutdown, data preservation and re-enable on the populated fixture, including after restore. Do not run the CI enable script on production. Actual live promotion requires a reviewed operational access path, operator audit, hosted RLS verification and explicit release approval.
