---
kod: D-006
tytul: Trener na żywo: pełny snapshot sesji z rev, pliki JSON poza repo
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-006 — Trener na żywo: pełny snapshot sesji z rev, pliki JSON poza repo

## Kontekst
Wysyłka ma być do skutku offline, a Dowódca i trener czytają dane narzędziem Read. Szkic treningu (D-002) nie ma id sesji.

## Decyzja
PWA wysyła po 2 s zbierania zmian cały stan sesji (wagi w kg, rosnący rev, sessionId = w_ + startedAt w base36) przez PUT; outbox w localStorage trzyma 1 stan na sesję; odbiornik zapisuje atomowo %USERPROFILE%\.panda-coach\live\current.json, przy końcu history/RRRR-MM-DD_<sessionId>.json.

## Konsekwencje
Brak kolejki zdarzeń i scalania — nowszy rev wygrywa, starszy jest ignorowany. Kształt szkicu D-002 bez zmian. Dane właściciela poza repo; retencja bez limitu do decyzji właściciela. Snapshot ≤ 64 KB (30 ćwiczeń × 30 serii).
