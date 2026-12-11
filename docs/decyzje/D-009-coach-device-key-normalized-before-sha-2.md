---
kod: D-009
tytul: Coach: device key normalized before SHA-256
status: przyjeta
data: 2026-12-11
autor: dowodca
---

# D-009 — Coach: device key normalized before SHA-256

## Kontekst
Owner types the device key on iPhone from a photo; ambiguous characters and separators cause typos.

## Decyzja
Key normalized before hashing: uppercase, strip spaces and dashes, O→0, I/L→1.

## Konsekwencje
Fewer failed logins; PWA and receiver must use the same normalization; slightly smaller effective alphabet (key stays ~130 bit).
