---
kod: D-011
tytul: Coach: decision conflicts 409; stale session PUT ignored
status: przyjeta
data: 2026-12-11
autor: dowodca
---

# D-011 — Coach: decision conflicts 409; stale session PUT ignored

## Kontekst
Suggestions can be decided twice (retry, two tabs); offline outbox can deliver a late PUT from an older session.

## Decyzja
A different second decision on a suggestion returns 409 {"error":"conflict"}; a late PUT from an older session does not overwrite active current.json (ended sessions go to history/).

## Konsekwencje
PWA must treat 409 as final state and refresh; live view always shows the newest session.
