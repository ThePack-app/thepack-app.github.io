# Genesis 2.0 release gate — NOT READY
Only development branches are authorized. No workflow in this document deploys or migrates production.

## Evidence required at the final candidate commit
- [ ] Static, browser, responsive, isolated HTTP and moderation suites pass in both repositories at the exact candidate SHA.
- [ ] Hosted staging Supabase Auth, Data API, actual account gate helpers and RLS reviewed; no real member data copied.
- [ ] Full community permissions, reporting limits, private-field privacy, data retention and account deletion reviewed.
- [ ] Existing direct messages, group messages, profiles, authentication, existing games and settings verified using consenting test accounts.
- [ ] Physical Chromebook, Android/Samsung Internet, iOS Safari/PWA, tablet and PS4 fallback checked.
- [ ] Voice and video quality, reconnection, permissions, background notifications, and PWA icon update behavior verified.
- [ ] Bounded capacity benchmark against isolated representative dataset; document actual plan limits and no automatic paid upgrade.
- [ ] Final brand mark approved.
- [ ] Reconcile production's separate coming-soon maintenance update without overwriting existing controls.
- [ ] Review additive database changes, backup/export and restore test, migration order, rollback plan; do not run candidate drafts against production.
- [ ] Verify both repository trees and deploy workflows; retain current manifest identity and scope.
- [ ] Explicit release approval after all gates are satisfied.

## Rollback plan (not executed)
Record both production main SHAs and their Pages deployments, preserve old icons and manifest identity, create rollback refs before promotion. Review actual backup availability and export schema/data using authorized free methods; test restore in isolation. Avoid dropping existing tables or reversing additive changes destructively. If release fails, revert code via reviewed commits and disable new features server-side. Database rollback is a separate reviewed operation; never blindly restore an old snapshot over new member activity. Keep production maintenance controls intact.

## Production reconciliation (development only)
Reviewed production main f0133e6196e8e014fa741b99874157b5bffe5f0e and retained its maintenance concept, preview and existing RPC names/confirmation phrases. Candidate uses neutral maintenance wording for future use. Admin controls disable during refresh and require authorized loaded status; no live lock/unlock or recipient save was invoked. Production SHAs at start: original f0133e6196e8e014fa741b99874157b5bffe5f0e, official f44261a0f59640d5d8a51575d4a631e9491570d8. Recheck actual status and verify backend gate before promotion.

## Recovery evidence
See GENESIS-RECOVERY.md. Dev.18 adds an automated disposable database backup/restore exercise. Actual production export, hosted restore, device testing and final release approval remain required. Do not label as RC.1 until gates pass.

## Dev.19 evidence and rollback safeguards
Dev.18 isolated integration and recovery succeeded in both repositories (runs 47183817611 and 47183840171); 2455 requests per repo, no failures, p95 at 500 concurrency 2221/2265 ms. Original responsive audit: 24 pages, 735 views, 7 skipped, 0 issues. New candidate-only restrictive RLS flags default OFF. Verify exact dev.19 results before any promotion. No hosted integration, real-device checks, production backup, logo approval or launch approval yet.

## Dev.20 media verification
Dev.19 original integrated suite passed. Added separate local-media workflow and GENESIS-DEVICE-TESTS.md; check actual CI result and retain manual device, hosted signaling, background push and recovery gates. The local transport test is not a full call-service integration test.

## Dev.21 notification and installed app verification
Dev.20 passed five workflows per repository (media 47185387784 / 47185409032). New isolated PWA workflow must pass on both exact candidate SHAs. Actual installed-app OS integration, real remote push receipts, background delivery, device permissions and hosted staging remain mandatory before RC.1. Do not deploy.

## Dev.22 notification session boundaries
Both dev.21 worker jobs passed. Added account-generation regression tests; verify dev.22 exact-SHA CI, hosted multi-account push ownership, physical device background/lock screen behavior and all previously listed gates. No production promotion.

## Dev.23 browser follow-up
Dev.21 official PWA run 47186364388 failed on Firefox controller acquisition after Chromium passed both UA/path pairs. Dev.23 changes the isolated test harness to use ordinary local navigation and provides failure diagnostics; no browser pass is claimed until CI proves it. Preserve physical-device and hosted gates.

## Dev.24 release safety checks
Official dev.23 PWA run 47186992483 passed all ten engine/path scenarios. The candidate mirror workflow now refuses non-main refs, without changing production. `genesis-release-policy.json` enumerates required checks; `node scripts/genesis-release-audit.cjs evidence.json` accepts a JSON array of `{repo,sha,runs}` from GitHub Actions and verifies exact SHA and branch, never authorizing promotion. Offline tests assert release and scope safeguards. Real device, hosted staging, backup and explicit approval remain mandatory.

## Dev.25 isolated security review
New catalog and invitation lifecycle audit must pass at the exact candidate in both repositories, including restore. Account deletion/retention is not approved: owner/sender/inviter references can block deletion; decide transfer, anonymization or approved deletion before migration. Do not remove existing data. CI fixtures are not actual hosted session revocation, account gating, or storage policy proof. No release approval.

## Dev.26 follow-up
Dev.25 database jobs 47187979460 and 47187984322 failed before the new tests could run. The corrected candidate must pass schema, HTTP, permissions and recovery checks in both repositories. No production operation.

## Dev.27 audit correction and handoff
Dev.26 original run 47188403620 reached the schema catalog audit after successful HTTP and browser checks, but failed on record p shadowing pg_proc alias p. Corrected query identifiers; all audit and restored checks must be rerun. See GENESIS-HANDOFF.md. Hosted staging, physical devices, retention, backup and approval remain open.

## Dev.28 final baseline
Tree comparison script `node scripts/genesis-tree-audit.cjs original-tree.json official-tree.json` accepts full recursive Git tree responses for exact candidate commits and fails on unexpected missing or modified files. No deploy or automatic approval. Final development baseline remains NOT READY until exact tests and external gates pass; do not assign RC.1 solely by completing development numbering.
