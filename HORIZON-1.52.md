# Project Horizon 1.52 — development preview

Professional communication for everyday hardware. Keep the moon/wolf brand mark, simplify the interface, preserve existing functionality.

This foundation includes neutral palettes, 36 local SVG launcher icons, clearer names and category/legacy-name search. No new libraries, schema changes or production deployment. Existing app identifiers, access checks, and navigation actions are unchanged.

Before release: test every app route, messaging, permissions, calling and recovery, notifications, privacy and abuse controls, device compatibility, installation and update behavior on both domains. Verify startup, memory and network usage against Aurora; no performance claims until measured. Check remaining pages for stale version labels and theme cache keys. Keep production on the current version until approved. PS4 and background calling remain subject to browser limitations.

## Build 2
- Device-local Auto, Lite, Balanced and Ultra visual modes, with conservative auto-detection of constrained devices. Lite reduces selected decorative effects only; media and networking behavior is unchanged.
- Vector icons for desktop/mobile primary navigation; search avoids rebuilding the pin editor on each keystroke. Dashboard polling stops when the tab is hidden and resumes on return.
- No database changes. Browser and real call tests remain required.

## Builds 3–5
- Align 19 additional shared-theme pages (including console) with current cache keys; keep purpose-built game art and existing access rules. Update major app names, startup labels and the separate developer tools palette.
- Add deterministic Node VM tests for the device-local visual mode settings, plus static source checks. No live requests, credentials or test user data are needed by these checks.
- Actual calls, message delivery, notifications, permissions and physical devices are not certified by static or simulated preference tests. Supabase and deployment remain unchanged. Performance modes are visual-only; no proven CPU/RAM gains or capacity numbers yet.
