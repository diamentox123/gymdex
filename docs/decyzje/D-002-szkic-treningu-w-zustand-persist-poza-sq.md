---
kod: D-002
tytul: Szkic treningu w zustand persist, poza SQLite
status: proponowana
data: 2026-12-11
autor: frontend
---

# D-002 — Szkic treningu w zustand persist, poza SQLite

## Kontekst
T-1684: trening na żywo był tylko w pamięci — iOS zamykający PWA w tle gubił go przed „Zakończ”.

## Decyzja
Aktywny trening zapisuje się po każdej zmianie przez zustand persist (klucz panda-workout-draft): localStorage na web, AsyncStorage natywnie; bez nowej tabeli i migracji. SW zostaje przy skipWaiting+clients.claim, poprawiona dokumentacja.

## Konsekwencje
Szkic nie trafia do kopii JSON. Zmiana kształtu WorkoutState wymaga podbicia version w persist. zustand/middleware na webie jest kierowany w metro.config.js na build CJS (ESM ma import.meta = biały ekran); CI sprawdza brak import.meta.
