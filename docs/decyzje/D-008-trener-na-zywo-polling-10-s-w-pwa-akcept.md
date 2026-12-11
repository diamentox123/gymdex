---
kod: D-008
tytul: Trener na żywo: polling 10 s w PWA, akceptacja wpisuje serię bez odhaczania
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-008 — Trener na żywo: polling 10 s w PWA, akceptacja wpisuje serię bez odhaczania

## Kontekst
EventSource nie wyśle nagłówka Authorization (klucz w URL wyciekłby do logów). Propozycje nie mogą zmieniać danych bez kliknięcia. Expo Go ma działać jak dotąd.

## Decyzja
Moduł tylko web (coach-sync.web.ts, natywny stub) pyta GET .../suggestions co 10 s przy aktywnym treningu i widocznej stronie, a odpowiedź PUT też niesie propozycje; karta „Trener AI” pod ćwiczeniem ma Akceptuj/Odrzuć, Akceptuj wpisuje kg i powtórzenia do wskazanej lub pierwszej nieodhaczonej serii bez oznaczania jej jako zrobionej.

## Konsekwencje
Propozycja widoczna w ≤ 10 s; brak ruchu bez treningu. Decyzja wraca przez outbox (idempotentny POST). Propozycja wygasa po 15 min, przy nowszej albo końcu treningu. Natywnie funkcji nie ma.
