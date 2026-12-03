# Horizon responsive audit (1.52)

Scope: every root HTML page, seven viewport sizes (320×568, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1920×1080), existing dialog states and selected account-gated screens. All browser requests outside the local fixture server are blocked; no real accounts, calls, messages, location, or database activity.

Baseline automated audit: 23 pages, 679 combinations, 3 hidden states skipped, no page-level overflow reported. That test did not establish that all controls were usable or visually appealing. Source inspection identified risks: a 6-control chat composer with narrower grid tracks, conflicting small-screen header rules, a group composer competing for width, fixed dialog widths and call windows, and tablet layout constraints.

The responsive layer applies narrower-dialog safeguards, dedicated mobile composer rows, small-phone two-row chat headers, tablet wrapping, call-control sizing and scrollability, and shared card/board/table sizing. It preserves all app IDs and logic; no feature removed. The enhanced audit measures key control widths and captures representative screenshots. Results do not replace real device and authenticated interaction tests. See Actions → Horizon responsive audit.

The enhanced audit completed all 679 combinations without hidden states skipped. It detected undersized attachment and emoji controls at tablet widths (768 and 1024 pixels). The final revision gives these controls at least 44 pixels and allows them to wrap. The updated regression job returns a failure if its layout criteria are violated. Physical devices and authenticated interactions still require separate verification.
