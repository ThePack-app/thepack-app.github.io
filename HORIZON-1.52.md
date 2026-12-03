# Project Horizon 1.52 — development preview

Professional communication for everyday hardware. Keep the moon/wolf brand mark, simplify the interface, preserve existing functionality.

This foundation includes neutral palettes, 36 local SVG launcher icons, clearer names and category/legacy-name search. No new libraries, schema changes or production deployment. Existing app identifiers, access checks, and navigation actions are unchanged.

Before release: test every app route, messaging, permissions, calling and recovery, notifications, privacy and abuse controls, device compatibility, installation and update behavior on both domains. Verify startup, memory and network usage against Aurora; no performance claims until measured. Check remaining pages for stale version labels and theme cache keys. Keep production on the current version until approved. PS4 and background calling remain subject to browser limitations.

## Build 2
- Device-local Auto, Lite, Balanced and Ultra visual modes, with conservative auto-detection of constrained devices. Lite reduces selected decorative effects only; media and networking behavior is unchanged.
- Vector icons for desktop/mobile primary navigation; search avoids rebuilding the pin editor on each keystroke. Dashboard polling stops when the tab is hidden and resumes on return.
- No database changes. Browser and real call tests remain required.
