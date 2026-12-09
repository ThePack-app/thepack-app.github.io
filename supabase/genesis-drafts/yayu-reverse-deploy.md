# Review-only release notes: reverse Pack reply and joined cues

- Apply the matching SQL once on the Pack database shared by the two hosts. Do not apply the rollback or fixture to production. Reversal restores the old matcher and the prior rate guard, removes the reverse settings functions, and retains the dormant preference column.
- Existing `pack_yayu_settings` calls and values are unchanged. `pack_yayu_reverse_settings` takes optional `p_enabled: boolean` and returns a scalar boolean. Reverse stays off until explicitly enabled.
- Deploy a small notification-preview edit with the existing `connecthub-push` Edge function before enabling the reverse path. Use the current checked-out function as the base and preserve all authorization settings. In the existing auto-reply receipt branch, replace only the following preview body expression:
  ```diff
  -body:preview?"Nuhu → Yayu! Your automatic reply was sent.":"Your automatic reply was sent."
  +body:"Your automatic reply was sent."
  ```
  This keeps the notification correct for both directions without storing or exposing any additional chat content.
- Run `psql -f tests/pack-yayu-reverse-chunks-test.sql` only against a disposable, empty Postgres database, never a real Pack project.
