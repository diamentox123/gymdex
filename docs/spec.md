# Specyfikacja: Panda Strength — trening na żywo z trenerem
Wersja: 1 · Data: 2026-12-11 · Autor: architekt (T-1702)

Kontrakt API (endpointy, pola, kody błędów): `docs/coach-api.md`. Ten plik mówi **co** i **kiedy gotowe**.

## 1. Cel i odbiorca
- Cel: trwający trening z PWA trafia na bieżąco (każda seria) na PC właściciela, trener AI odsyła propozycję następnej serii, a właściciel przyjmuje ją jednym dotknięciem.
- Odbiorca: jeden użytkownik — właściciel, iPhone (PWA z `https://diamentox123.github.io/gymdex/`, Safari, Tailscale włączony) i jego PC z Windows 11.
- Miara sukcesu: propozycja pojawia się przy ćwiczeniu w czasie przerwy (≤ 60 s od odhaczenia serii), zero utraconych serii przy braku sieci.

## 2. Zakres
**W zakresie:**
- Odbiornik na PC (`coach/`, Node 22, bez zależności npm), wystawiony tylko w tailnecie przez `tailscale serve` (HTTPS `*.ts.net`).
- Sync w PWA: kolejka wysyłki (outbox) do skutku, ustawienia z kluczem urządzenia, karta propozycji „Akceptuj / Odrzuć”.
- Narzędzia CLI dla trenera AI: `coach/wait.mjs` (czeka na nową serię), `coach/suggest.mjs` (zapisuje propozycję).
- Rola HQ „trener” (sonnet) uruchamiana na czas jednego treningu.

**Poza zakresem (świadomie):**
- Aplikacja natywna (Expo Go): bez tej funkcji, kod natywny bez zmian (stub). Powód: właściciel trenuje z PWA; mniej powierzchni testów.
- Funnel, dostęp z internetu, konta, wiele urządzeń, push/SSE, synchronizacja historii i bazy SQLite (wysyłamy tylko trwający trening).
- Automatyczny start trenera przez HQ (wymaga zmiany HQ — osobne zadanie, patrz §8).

## 3. Ekrany i moduły
- K1. Gotowe, gdy nowe pliki to wyłącznie: `coach/**` (odbiornik, CLI, testy `*.test.mjs`, `README.md`, `.env.example`), `src/lib/coach-*.ts` (+ warianty `.web.ts`), `src/components/workout/CoachSuggestion.tsx`, `src/components/CoachSettings.tsx`; zmienione: `src/app/(tabs)/profile.tsx`, `src/components/workout/ExerciseCard.tsx`, `src/app/_layout.tsx`; a `git ls-files | grep -E '(^|/)\.env$'` nic nie zwraca.

### 3.1 Odbiornik na PC (`coach/server.mjs`) — backend
Dane w `%USERPROFILE%\.panda-coach\` (poza repo): `.env`, `live/current.json`, `history/RRRR-MM-DD_<sessionId>.json`, `suggestions/<sessionId>.json`, `suggestions/inbox/`, `logs/coach.log`.
- K2. Gotowe, gdy `node --env-file=%USERPROFILE%\.panda-coach\.env coach/server.mjs` słucha tylko na `127.0.0.1:4780` (`netstat -ano | findstr 4780` → brak `0.0.0.0`), a bez `PANDA_COACH_KEY_SHA256` w env kończy się kodem ≠ 0 i komunikatem.
- K3. Gotowe, gdy w `coach/` nie ma `package.json` z zależnościami, a każdy `import` w `coach/*.mjs` zaczyna się od `node:` albo `./`.
- K4. Gotowe, gdy każde żądanie poza `OPTIONS` bez nagłówka `Authorization: Bearer <klucz>` albo ze złym kluczem dostaje 401, z dobrym — 2xx; serwer porównuje SHA-256 klucza z `PANDA_COACH_KEY_SHA256` przez `crypto.timingSafeEqual`, a `.env` nie zawiera samego klucza.
- K5. Gotowe, gdy przy ustawionym `PANDA_COACH_TS_LOGIN` żądanie bez nagłówka `Tailscale-User-Login` albo z innym loginem dostaje 403 (także z dobrym kluczem).
- K6. Gotowe, gdy `OPTIONS` z `Origin: https://diamentox123.github.io` zwraca 204 z `Access-Control-Allow-Origin` równym dokładnie temu originowi, `Allow-Headers: authorization, content-type`, `Allow-Methods: GET, PUT, POST`, `Max-Age: 600`; inny origin → 403 bez nagłówków CORS; nigdzie nie ma `*` ani `Allow-Credentials`.
- K7. Gotowe, gdy ciało > 64 KB → 413, `Content-Type` inny niż `application/json` → 415, zły JSON → 400, nieznane pole / zakres / typ → 422 z nazwą pola, `sessionId` spoza `^[a-z0-9_-]{1,40}$` (np. `..%2F..`) → 422 i żaden plik nie powstaje poza katalogiem danych — każdy przypadek pokryty w `node --test coach/` (kod wyjścia 0).
- K8. Gotowe, gdy ponad 120 żądań na minutę → 429 z `Retry-After`, a każda odpowiedź ma `Cache-Control: no-store` i `X-Content-Type-Options: nosniff`.
- K9. Gotowe, gdy `PUT /v1/sessions/<id>` z wyższym `rev` w ≤ 1 s nadpisuje atomowo (zapis do pliku tymczasowego + `rename`) `live/current.json` sformatowanym JSON-em według `docs/coach-api.md` §3; niższy lub równy `rev` → 200 `{"stored":false}` i plik bez zmian; `status:"ended"` → kopia w `history/` i `current.json` z `"active": false`.
- K10. Gotowe, gdy `logs/coach.log` w katalogu danych (i stdout) zawiera tylko czas, metodę, ścieżkę bez query, status i czas trwania: `grep -c "<klucz>" coach.log` = 0 i brak treści ciał żądań.

### 3.2 CLI trenera (`coach/wait.mjs`, `coach/suggest.mjs`) — backend
- K11. Gotowe, gdy `node coach/wait.mjs --after-rev <n> --timeout 540` kończy się kodem 0 i wypisuje krótkie podsumowanie (ćwiczenia, serie zrobione/plan, ostatnia seria, decyzje o propozycjach) zaraz po pojawieniu się `rev > n`; kodem 3 po upływie limitu; kodem 4, gdy trening ma `active:false`.
- K12. Gotowe, gdy `node coach/suggest.mjs --exercise <liveId> [--set <setId>] --weight-kg 42.5 --reps 8 [--note "…"]` dla poprawnych danych kończy się kodem 0, a propozycja w ≤ 2 s jest w `GET /v1/sessions/<id>/suggestions`; dla nieznanego ćwiczenia, ciężaru spoza 0–500 kg, powtórzeń spoza 1–100 albo notatki > 140 znaków kończy się kodem 2 z opisem i nic nie dodaje; nowa propozycja dla tego samego ćwiczenia zastępuje poprzednią oczekującą (status `superseded`).

### 3.3 PWA — ustawienia (Profil → „Trener na żywo”) — frontend, tylko web
- K13. Gotowe, gdy na natywnym buildzie sekcji nie ma, `src/lib/coach-sync.ts` (natywny) jest pustym stubem, a `npm run typecheck` i `npm test` kończą się kodem 0.
- K14. Gotowe, gdy sekcja ma pola „Adres PC” (https, walidacja `https://…ts.net:8443`) i „Klucz urządzenia” (maskowany), przyciski „Zapisz”, „Sprawdź połączenie” (wynik: „Połączono” / „Zły klucz” / „Brak połączenia z PC”) i „Usuń klucz”; dane leżą w `localStorage` pod `panda-coach-config`, a wyeksportowana kopia JSON nie zawiera klucza (`grep` = 0).

### 3.4 PWA — wysyłka treningu — frontend
- K15. Gotowe, gdy bez konfiguracji albo przy wyłączonym PC trening przebiega jak dotąd: brak okienek błędów, brak nieobsłużonych wyjątków w konsoli, każde żądanie ma limit 8 s.
- K16. Gotowe, gdy przy włączonej sieci odhaczona seria jest w `live/current.json` w ≤ 5 s (zmiany zbierane 2 s, potem jedna wysyłka pełnego stanu).
- K17. Gotowe, gdy w trybie samolotowym 3 odhaczone serie, ubicie i ponowne otwarcie PWA, a potem włączenie sieci dają w ≤ 60 s wszystkie 3 serie w `current.json`; outbox (`localStorage` `panda-coach-outbox`) trzyma najwyżej 1 stan na sesję i ponawia z odstępem 2→60 s oraz przy `online` / `visibilitychange`.
- K18. Gotowe, gdy żądania do PC idą tylko przy aktywnym treningu z konfiguracją i widocznej stronie (DevTools Network: 0 żądań do `ts.net` bez treningu), a Cache Storage service workera nie zawiera żadnego adresu `ts.net`.

### 3.5 PWA — propozycje — frontend
- K19. Gotowe, gdy oczekująca propozycja pojawia się w ≤ 10 s (polling co 10 s + odpowiedź na `PUT`) jako karta pod nagłówkiem ćwiczenia: „Trener AI: 42,5 kg × 8”, notatka, przyciski „Akceptuj” i „Odrzuć” z `accessibilityLabel`; ciężar w jednostce użytkownika (kg/lb).
- K20. Gotowe, gdy do kliknięcia stan treningu jest identyczny jak przed propozycją (porównanie snapshotu), „Akceptuj” wpisuje ciężar i powtórzenia do wskazanej albo pierwszej nieodhaczonej serii (gdy brak — dodaje serię), **nie** oznacza jej jako zrobionej, a „Odrzuć” niczego nie zmienia; decyzja trafia (także przez outbox) do `suggestions/<sessionId>.json` jako `accepted` / `rejected`.
- K21. Gotowe, gdy propozycja znika bez zmian w danych, gdy: jest starsza niż 15 min, przyszła nowsza dla tego ćwiczenia, ćwiczenie usunięto albo trening się skończył.

### 3.6 Trener AI (rola HQ „trener”) — Dowódca
- K22. Gotowe, gdy pracownik roli „trener” (sonnet) w pętli `wait.mjs` → decyzja → `suggest.mjs` daje przy treningu z ≥ 2 ćwiczeniami co najmniej jedną propozycję, kończy pracę sam przy kodzie 4 albo po 20 min bez nowej serii i ma tylko narzędzia Read i Bash ograniczony do `node coach/*.mjs`.

### 3.7 Wdrożenie i całość — właściciel + QA
- K23. Gotowe, gdy `tailscale serve status` pokazuje `:8443 (tailnet only)` → `http://127.0.0.1:4780`, a `tailscale funnel status` nie pokazuje Funnel dla żadnego portu.
- K24. Gotowe, gdy na iPhonie przez Tailscale przechodzi scenariusz: start treningu → 2 serie → propozycja → „Akceptuj” → seria odhaczona → „Zakończ”; dowód: zrzut karty propozycji i plik `history/…json` ze statusem `accepted`.

## 4. Dane i integracje
- Dane: trwający trening (nazwy ćwiczeń, serie: kg, powtórzenia, RPE/RIR, czas, dystans, „Poprzednio”, notatki ≤ 500 znaków). Bez pomiarów ciała i historii. Na PC w JSON, bezterminowo, usuwa właściciel (`coach/README.md` opisuje dane i jak je skasować).
- Klucz: generuje `node coach/gen-key.mjs` (130 bitów, 7 grup po 4 znaki Crockford base32, wygodne do wpisania), wypisuje go raz na ekran, do `.env` zapisuje tylko SHA-256. W PWA: `localStorage`, poza SQLite i kopią. Wymiana klucza = ponowne `gen-key` + restart.
- Integracje: tylko PC właściciela przez Tailscale. Zero usług zewnętrznych.

### Model zagrożeń
| Kto | Co próbuje | Jak chronimy |
|---|---|---|
| Ktoś z internetu | odczyt / zmiana danych | brak Funnel, serwer tylko `127.0.0.1`, `serve` „tailnet only” (K2, K23) |
| Inne urządzenie w tailnecie (np. przejęty VPS) | wysłać fałszywy trening, czytać propozycje | klucz Bearer 130 bit (K4); login Tailscale (K5); zalecany ACL tylko iPhone → PC:8443 (§8) |
| Obca strona w Safari | CSRF / odczyt cross-origin | CORS z dokładnym originem, preflight, brak cookies, klucz w nagłówku (K6) |
| Inna strona pod `diamentox123.github.io` (ten sam origin) | odczyt klucza z `localStorage` | tylko własne repo właściciela; ryzyko przyjęte, klucz można wymienić w 1 min |
| Złośliwe dane | path traversal, ogromne ciało, wstrzyknięcie do promptu trenera | walidacja i limity (K7, K8), `sessionId` z wzorca, trener traktuje pliki jako dane, ma tylko CLI (K22) |
| Błędna propozycja AI | zmiana danych | nic bez kliknięcia; akceptacja nie odhacza serii; zakres 0–500 kg (K12, K20) |
| Wyciek z logów / repo | klucz | logi bez nagłówków i ciał (K10), `.env` poza repo, w `.env` tylko hash (K1, K4) |

## 5. Wymagania profilu (aplikacja) — ocenia rubryka, bez nowych K
- A1: jeden użytkownik, autoryzacja kluczem przy każdym żądaniu na serwerze. A2: `coach/.env.example` bez wartości, `.env` poza repo. A4: odbiornik bez zależności; PWA bez nowych pakietów.
- A5 / AI Act: karta propozycji oznaczona „Trener AI”. Bez analityki.
- Nie dotyczy: A3 (brak kont; dane na PC kasuje właściciel, README), A6 (brak haseł — klucz urządzenia jako hash).
- Dostępność: przyciski karty z etykietami, cel dotyku ≥ 44 pt.

## 6. Wygląd i jakość — ocenia rubryka QA (O3, O5)
- Karta propozycji w stylu istniejących kart (`useTheme()`), akcent kolorem `primary`; 360–430 px bez rozpychania wiersza; konsola bez błędów (O5).

## 7. Stack i decyzje
- Odbiornik: Node 22 tylko z modułów `node:`, autostart skrótem w folderze Autostart (jak HQ) z pętlą restartu. PWA: moduły `.web.ts`, `fetch`, polling.
- Decyzje: D-003 odbiornik i autostart, D-004 HTTPS `serve :8443` + CORS, D-005 klucz + login Tailscale, D-006 snapshot i pliki JSON, D-007 trener AI przez CLI, D-008 polling i akceptacja — status w `docs/decyzje/AKTYWNE.md`. Szkic treningu (D-002) bez zmian kształtu: `sessionId` = `w_` + `startedAt` w base36.
- Koszt: 0 zł (Tailscale Personal, Node lokalnie). Trener: ok. 0,5–1,5 mln tokenów sonnet na trening (głównie odczyt z cache), w ramach subskrypcji; opóźnienie propozycji ok. 15–45 s.

### Zadania dla ról
| ID | Rola | Co oddaje | Zależy od | Zamyka |
|---|---|---|---|---|
| Z1 | backend | `coach/server.mjs`, walidacja, pliki, inbox, `gen-key`, testy `node --test`, README, launcher | — | K2–K10 |
| Z2 | backend | `coach/wait.mjs`, `coach/suggest.mjs` | Z1 | K11, K12 |
| Z3 | frontend | ustawienia + outbox + wysyłka (`coach-sync.web.ts`, stub natywny) | `docs/coach-api.md` (równolegle z Z1, test z Z1) | K13–K18 |
| Z4 | frontend | karta propozycji i akceptacja | Z3 | K19–K21 |
| Z5 | właściciel (Dowódca prowadzi) | `gen-key`, `.env`, `tailscale serve --bg --https=8443 http://127.0.0.1:4780`, skrót autostartu | Z1 | K23 |
| Z6 | Dowódca | rola „trener” w HQ + instrukcja | Z2 | K22 |
| Z7 | QA | testy K1–K24, scenariusz na iPhonie | Z1–Z6 | K1, K24 |

## 8. Otwarte pytania do klienta
- [UZUPEŁNIJ: Czy ograniczyć ACL Tailscale tak, by do portu 8443 PC miał dostęp tylko iPhone? Zalecane — VPS-y w tailnecie są na tym samym loginie, więc K5 ich nie odetnie.] — blokuje: nic (klucz chroni), wzmacnia model zagrożeń.
- [UZUPEŁNIJ: Start trenera: v1 ręcznie (piszesz Dowódcy „trening”, on uruchamia trenera). Czy chcesz później start automatyczny po pierwszej serii (zmiana HQ, osobne zadanie)?] — blokuje: nic.
- [UZUPEŁNIJ: Jak długo trzymać historię treningów na PC (domyślnie bez limitu, kasujesz ręcznie)?] — blokuje: nic.
