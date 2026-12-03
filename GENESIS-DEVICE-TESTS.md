# Genesis physical-device verification (not yet performed)
Use an authorized isolated staging build and consenting test accounts only. Do not point a local test at production or bypass device permissions. Record build SHA, device/browser version, result and reproduction steps; avoid screenshots containing actual chats or tokens.

| Test | Chromebook | Android/Samsung Internet | iPhone Safari/PWA | Tablet | PS4 fallback |
|---|---|---|---|---|---|
| Login, logout, account separation | Pending | Pending | Pending | Pending | Pending |
| Send, receive, attachment, draft, unread | Pending | Pending | Pending | Pending | Pending |
| Voice/video, mute, camera and end call | Pending | Pending | Pending | Pending | Host companion only |
| Switch network, reconnect, foreground/background | Pending | Pending | Pending | Pending | Host companion only |
| Permission denied, revoke, device release | Pending | Pending | Pending | Pending | Host companion only |
| Background push, private previews, tap routing | Pending | Pending | Pending | Pending | Browser support check |
| Install/update PWA icon, preserve account | Pending | Pending | Pending | Pending | Not assumed supported |
| Navigation, rotation, keyboard/controller | Pending | Pending | Pending | Pending | Pending |

Automated media test uses real Chromium RTCPeerConnection instances on one loopback origin, fake camera/mic, actual Pack preflight/capture/toggle/dock functions, manual in-memory offer/answer and ICE exchange, no STUN/TURN or hosted database. It verifies local audio/video RTP receipt, not subjective quality or remote signaling, OS background behavior, hardware routing, physical devices or real push delivery. Keep every manual gate open until evidence is recorded.
