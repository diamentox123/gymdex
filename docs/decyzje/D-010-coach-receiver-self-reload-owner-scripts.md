---
kod: D-010
tytul: Coach: receiver self-reload; owner scripts in coach/
status: przyjeta
data: 2026-12-11
autor: dowodca
---

# D-010 — Coach: receiver self-reload; owner scripts in coach/

## Kontekst
Owner has limited PC time; later fixes must not need owner action. Spec K1 allows new files only under coach/**.

## Decyzja
start-coach.cmd loop reloads the receiver when coach/*.mjs or .env change. owner-setup.ps1 and show-address.ps1 live in coach/. owner-setup writes PANDA_COACH_TS_LOGIN.

## Konsekwencje
Every commit to coach/*.mjs goes live on the owner's PC immediately — changes there need tests before commit and review.
