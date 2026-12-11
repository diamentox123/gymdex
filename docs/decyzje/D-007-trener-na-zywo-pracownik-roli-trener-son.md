---
kod: D-007
tytul: Trener na żywo: pracownik roli „trener” (sonnet) na trening, CLI wait/suggest
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-007 — Trener na żywo: pracownik roli „trener” (sonnet) na trening, CLI wait/suggest

## Kontekst
Dowódca ma tylko Read i narzędzia HQ — nie zapisze pliku. Propozycja ma przyjść w czasie przerwy (90–180 s).

## Decyzja
Na czas treningu Dowódca uruchamia pracownika roli „trener” (sonnet) z Read i Bash ograniczonym do node coach/*.mjs: wait.mjs blokuje do nowej serii i wypisuje podsumowanie, suggest.mjs waliduje i zapisuje propozycję do suggestions/inbox/, którą odbiornik sprawdza ponownie; trener kończy przy końcu treningu albo po 20 min ciszy.

## Konsekwencje
Opóźnienie ok. 15–45 s; ok. 0,5–1,5 mln tokenów sonnet na trening (głównie cache), w ramach subskrypcji. Dowódca może czytać live/current.json. v1 start ręczny (wiadomość do Dowódcy); auto-start wymaga zmiany HQ. Odrzucone: reguła progresji bez AI (mniej elastyczna), Dowódca bez narzędzia zapisu.
