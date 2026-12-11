---
kod: D-005
tytul: Trener na żywo: klucz 130 bit (w .env tylko SHA-256) + login Tailscale
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-005 — Trener na żywo: klucz 130 bit (w .env tylko SHA-256) + login Tailscale

## Kontekst
Tailnet zawiera też VPS-y na tym samym koncie; potrzebne uwierzytelnienie niezależne od sieci, wpisywane raz w PWA, sekret poza repo.

## Decyzja
Każde żądanie niesie Authorization: Bearer z kluczem 130 bit (Crockford base32, 7 grup po 4 znaki) generowanym przez coach/gen-key.mjs; serwer porównuje SHA-256 z .env przez timingSafeEqual i dodatkowo wymaga nagłówka Tailscale-User-Login równego PANDA_COACH_TS_LOGIN; limity: ciało 64 KB, 120 żądań/min, ścisła walidacja pól.

## Konsekwencje
Wyciek .env nie ujawnia klucza; wymiana = gen-key + restart. Klucz w localStorage widzą wszystkie strony pod diamentox123.github.io (ryzyko przyjęte). Login nie odcina VPS-ów — zalecany ACL Tailscale (pytanie do właściciela). Logi bez nagłówków i ciał.
