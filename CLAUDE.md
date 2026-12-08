# Panda Strength

Aplikacja na iPhone'a do treningu siłowego (Expo SDK 54, React Native, offline, SQLite) — klon w stylu Strong.

Pokój HQ w folderze `C:\Users\diame\Desktop\Projekty\panda-strength`, założony 2026-12-08.

## Jak pracujemy (agenci HQ)
- Pracujesz nad jednym zadaniem z odprawy. Gdy skończysz albo utkniesz, wyślij raport narzędziem `task_update` (do 800 tokenów, ok. 2800 znaków; raport QA z rubryką do ok. 1600): status, zmienione pliki i commity, nowe decyzje, otwarte pytania, dowody (polecenia i kody wyjścia).
- Kontrakt projektu to `docs/spec.md` (pisze go architekt, kryteria akceptacji K1, K2…): budujesz i sprawdzasz według niego; luka albo sprzeczność → raport. Brak `docs/spec.md`, a jest `docs/plan.md` → traktuj plan jako spec, jego kryteria bez numerów numeruj sam (K1…) i napisz to w raporcie.
- Decyzje projektowe zapisuj narzędziem `decyzja_dodaj` — jedna decyzja, jedno zdanie sedna. Nie edytuj ręcznie plików w `docs/decyzje/`.
- Zanim zaczniesz coś od zera, sprawdź pamięć: `pamiec_szukaj`.
- Projekt z kodem: strukturę (pakiety, drzewo, trasy, punkty wejścia, testy) masz w mapie automatycznej z pierwszego promptu — HQ liczy ją z repo. Mapa kodu `docs/MAPA-KODU.md` opisuje „dlaczego”, obszary, polecenia, konwencje i pułapki: czytaj ją przed przeszukiwaniem repo, a zmieniając konwencje albo dodając nowy obszar aktualizuj ją w tym samym commicie (list plików do niej nie dopisuj).
- Szerokie przeszukiwanie kodu zlecaj sub-agentowi Explore i wracaj tylko ze streszczeniem.
- Teksty dla użytkownika po polsku, kod i identyfikatory po angielsku.
- Commituj po każdej skończonej części; wiadomość commita po angielsku.

## Aktywne decyzje
@docs/decyzje/AKTYWNE.md

## Zasady projektu (Expo)
@AGENTS.md
