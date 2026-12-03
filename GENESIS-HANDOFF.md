# Genesis 2.0 administrator handoff — HOLD

Development branch: project-genesis-2.0. This document is not release authorization.

## 1. Confirm development evidence
- Open Actions for both repositories. All six named required workflows in genesis-release-policy.json must pass at the exact candidate heads. A previous successful build is not a substitute.
- Compare shared site files and candidate tests; the official mirror has its own distribution workflow.
- Review GENESIS-RELEASE-GATE.md and GENESIS-RECOVERY.md. Record failures and resolve them before promotion.

## 2. Complete external checks
- Allocate an authorized free staging project without repurposing or pausing an existing project. If no free slot exists, leave the hosted integration gate open.
- Validate actual Auth, session revocation, Data API, Realtime, Storage, maintenance/account helpers, RLS and feature controls using consenting synthetic accounts. Do not copy real private conversations into staging.
- Complete GENESIS-DEVICE-TESTS.md on actual devices, including a PWA update and push receipt with screen locked, real two-device media, and PS4 fallback.
- Confirm ownership transfer and retention/account deletion policy. Candidate foreign keys can block account deletion; no destructive automatic deletion is authorized.
- Approve branding; verify current free service limits, authorized private backup/export and recovery rehearsal.

## 3. Prepare release (only after explicit approval)
- Record actual production heads and deployment identifiers, confirm maintenance state and retain access controls. Record a rollback point for each repository.
- Review additive migration sequence and grants; new features remain disabled until validated. Never execute the fixture schema or enablement scripts against production.
- Prepare the approved migration separately from development SQL. Verify the original site and official mirror, preserving manifest identity.
- Verify member access, login, existing messages and groups, media and push. Reopen separately using authorized administration only after the release checks pass.
- If any check fails, keep maintenance enabled, stop promotion, follow the recovery runbook and preserve newly written data.

## Current limitations
No physical device or hosted staging verification is recorded. No production backup has been created by this work. CI artifacts and timings describe disposable synthetic data, not hosted capacity. The developer cannot certify final readiness based on CI alone.

## Final code baseline
Dev.28 freezes feature scope for final verification. Use the offline tree comparison script with untruncated recursive trees from the exact candidate heads. The checked exception list permits only existing repository-specific files. All shared website and test files must agree. This does not bypass any manual gate.
