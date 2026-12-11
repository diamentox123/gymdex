---
kod: D-003
tytul: Trener na żywo: odbiornik Node 22 bez zależności, 127.0.0.1:4780, autostart
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-003 — Trener na żywo: odbiornik Node 22 bez zależności, 127.0.0.1:4780, autostart

## Kontekst
Trwający trening z PWA ma trafiać na PC właściciela (Windows 11, Node 22.20). Brak płatnych usług, minimum powierzchni ataku. HQ startuje skrótem w folderze Autostart.

## Decyzja
Odbiornik coach/server.mjs pisany tylko na modułach node: (http, crypto, fs), słucha wyłącznie na 127.0.0.1:4780 i startuje ze skrótu w folderze Autostart z pętlą restartu, z env z %USERPROFILE%\.panda-coach\.env.

## Konsekwencje
Zero npm = zero łańcucha dostaw i npm audit; walidację piszemy ręcznie i testujemy node --test. Bez serwera PC aplikacja działa normalnie (outbox). Odrzucone: Express/Fastify (zależności), usługa Windows (cięższy setup), Docker.
