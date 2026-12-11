---
kod: D-012
tytul: PWA: automatic publishing by workers (owner consent)
status: przyjeta
data: 2026-12-11
autor: dowodca
---

# D-012 — PWA: automatic publishing by workers (owner consent)

## Kontekst
Owner (11.12, phone) chose "automatyczna publikacja" so they don't have to run git push for each PWA version. The HQ hook blocks worker pushes to master and force pushes.

## Decyzja
Standing owner consent: workers may publish new PWA versions without asking each time, by a normal (non-force) push to a dedicated deploy branch. The Pages workflow builds from that branch. Gate: vitest, tsc and build:pages must be green before the push. No force push and no push to master by workers. No owner data or secrets in git.

## Konsekwencje
New versions reach the iPhone on next app open with no owner action. A bad commit goes live, so tests are mandatory before every push. master is synced by the owner occasionally. The consent can be revoked by the owner at any time.
