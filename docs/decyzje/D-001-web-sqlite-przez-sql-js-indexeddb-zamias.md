---
kod: D-001
tytul: Web: SQLite przez sql.js + IndexedDB zamiast expo-sqlite web
status: proponowana
data: 2026-12-11
autor: frontend
---

# D-001 — Web: SQLite przez sql.js + IndexedDB zamiast expo-sqlite web

## Kontekst
PWA na iPhonie (Safari, ekran początkowy), hosting za darmo na GitHub Pages. expo-sqlite na webie wymaga SharedArrayBuffer, czyli nagłówków COOP/COEP — GitHub Pages ich nie ustawia, a obejście coi-serviceworker (przeładowanie strony przez SW) jest kruche w trybie standalone na iOS.

## Decyzja
Na webie baza to sql.js (SQLite WASM w pamięci, synchroniczny) z tym samym schematem i bootstrapem co natywnie, opakowany adapterem o API expo-sqlite (execSync/runSync/getAllSync/prepareSync) i drizzle sql-js; cały plik bazy zapisywany do IndexedDB (autozapis co 1,5 s, przy schowaniu karty i pagehide) plus navigator.storage.persist().

## Konsekwencje
Bez COOP/COEP i bez SharedArrayBuffer — działa na każdym statycznym hostingu i offline. Kod web w plikach *.web.ts, natywna ścieżka bez zmian. Ryzyko: zapis całej bazy naraz (OK przy obecnym rozmiarze ~kilkaset KB), utrata do ~1,5 s zmian przy nagłym zabiciu karty, Safari może wyczyścić dane witryny — stąd eksport kopii w Ustawieniach.
