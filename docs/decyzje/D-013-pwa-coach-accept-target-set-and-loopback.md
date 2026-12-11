---
kod: D-013
tytul: PWA coach: accept target set and loopback URL only on localhost
status: proponowana
data: 2026-12-11
autor: frontend
---

# D-013 — PWA coach: accept target set and loopback URL only on localhost

## Kontekst
T-1704: Accept must write into a set without ticking it; local E2E needs the receiver on a different port over http.

## Decyzja
Accept writes into the hinted set if it exists and is not done, otherwise into the first unticked set, otherwise it adds a set; http://localhost|127.0.0.1:<port> is accepted as the PC address only when the PWA itself is served from localhost.

## Konsekwencje
A ticked set is never overwritten; production (github.io) accepts only https://*.ts.net:8443.
