---
kod: D-014
tytul: Coach context: PUT /v1/context gzip 1 MB/16 MB, backup tables, keep 3
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-014 — Coach context: PUT /v1/context gzip 1 MB/16 MB, backup tables, keep 3

## Kontekst
On 11.12 the owner asked that the trainer also see past workouts, body measurements and everything else entered in the app. Today the receiver only gets the live workout (≤64 KB). The owner's copy measured locally: 23 workouts, 381 sets → 149 KB JSON / 10.5 KB gzip. Forecast at 4 workouts/week: 1 year ≈1.2 MB / 80 KB gzip, 5 years ≈5.6 MB / 400 KB gzip, so the 64 KB limit would break after about 2 months.

## Decyzja
The PWA sends a full read-only context snapshot via a separate PUT /v1/context, mandatory gzip (CompressionStream): body {v:1, generatedAt, hash=SHA-256 of JSON.stringify(tables), tables=exportData().tables (10 backup tables)}. Limits: 1 MB compressed, 16 MB after gunzip (maxOutputLength), flat-row validation. generatedAt ≤ stored or same hash → stored:false. The PC stores ctx-<generatedAt>.json.gz atomically plus latest.json metadata, keeps the 3 newest versions, and --purge deletes everything. The trainer reads only the ≤6000-character summary from coach/context.mjs. The PWA outbox keeps only a marker. Triggers: workout start (after GET meta), Finish, DB change during a workout (10 s debounce).

## Konsekwencje
Reuses the existing backup format, so there is no new serializer, and the key from localStorage can never be in the body. Health data (measurements, notes) now sits on the PC: protected by the user-profile ACL, 3-version retention and purge; disk encryption is recommended (open question). CORS Allow-Headers gains content-encoding. This is a new spec v2 with K25–K33 and tasks Z8 (backend), Z9 (frontend) and Z10 (QA). Browsers without CompressionStream send no context. The limit leaves roughly 10 years of headroom.
