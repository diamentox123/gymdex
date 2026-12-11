---
kod: D-017
tytul: RIR: pole opcjonalne, w UI 0–4 (4 = 4+), odbiornik przyjmuje całkowite 0–10
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-017 — RIR: pole opcjonalne, w UI 0–4 (4 = 4+), odbiornik przyjmuje całkowite 0–10

## Kontekst
Trener prosi o RIR. Kolumna workout_sets.rir, pole w szkicu i w snapshocie już istnieją (0–10, klucz wymagany); brakuje tylko pola w UI (T-1719). Snapshot odrzucony 422 w ogóle nie dociera na PC, więc walidacja pola opcjonalnego nie może być ostrzejsza niż dane z aplikacji.

## Decyzja
PWA pokazuje przy serii opcjonalny wybór RIR —/0/1/2/3/4+ i zapisuje liczbę 0–4 do istniejącej kolumny (bez migracji); w snapshocie klucz rir staje się opcjonalny, wartość null albo liczba całkowita 0–10 (szerszy zakres dla zgodności z kopiami), a wait.mjs i context.mjs wypisują 4 i więcej jako „4+”.

## Konsekwencje
Stare klienty (rir:null albo bez klucza) działają; bez migracji SQLite i bez zmiany kształtu szkicu (D-002). Trener traktuje 4+ jak RIR ≥ 4 (poprawka +1, WIEDZA §2.2). Brak RIR dalej liczy się jak RIR 0 w e1RM (D-015) i jak „brak danych” w WIEDZA §2.6; trener prosi o RIR najwyżej raz na trening.
