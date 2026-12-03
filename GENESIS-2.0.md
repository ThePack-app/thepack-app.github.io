# Project Genesis 2.0 — development build 1

Approved direction: everyday communication first, original brand symbol and gradient, ten selectable themes, integrated applications, customizable bottom navigation, desktop rail, orientation-responsive layouts, message styles, context-aware composer, Meet-inspired call controls, communities, profiles, notifications, and optional entertainment.

Build 1 implements the communication-first entry screen, ten theme palettes, account-local saved settings (with previous preference migration), five-position mobile navigation with Chats and Apps retained, three conversation density/roundness options, contextual message composer, desktop department shortcuts and calling visual refinements. The brand logo is still provisional. Existing data, authorization, notification delivery and media engines are unchanged. Manifest identity/start/scope remain unchanged. New icons, community backend, profile backend, integrated routing, onboarding, device tests and actual call tests are not complete. No production changes are authorized until release gates pass.

## Build 2
Integrated same-origin legacy workspaces for allowlisted member apps using the existing iframe (camera/microphone/location remain blocked there, with full-app fallback). Administrative and console routes retain separate handling. Reuses existing group chats, private text channels, and profile tools. Added optional onboarding guide, three mobile navigation presets, profile entry and community entry. The profile and channel database structures already exist; no migration has been applied. True Discord-style role-managed servers, channel permissions, invites, reporting and voice rooms still need a separate backend design and isolated security testing. The gradient profile header is a UI preview, not an uploaded profile banner. No new backend claims.

## Build 3 candidate branding
Original abstract Genesis mark in gradient blue/violet, SVG, 180/192/512 PNG and transparent notification badge. Candidate only, pending brand review. Manifest id, scope and start URL are unchanged; installed app icon updates remain subject to OS/browser approval. The old icon files remain for rollback. Existing push event handling and registration scope are unchanged.

## Build 4
Added explicit installed-app update check (no forced reload during calls), expanded regression coverage to the intro flow, embedded route restrictions, three navigation presets, PNG decoding and unchanged PWA identity. Corrected the narrowest mobile composer to allocate a separate full-width input row. Existing account data and production remain unchanged. No browser is guaranteed to refresh installed launcher icons without user approval.
