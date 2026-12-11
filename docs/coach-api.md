# Kontrakt API: odbiornik „trener na żywo” (v1, §6 kontekst — T-1712)

Uzupełnienie `docs/spec.md` (kryteria K). Adres bazowy: `https://<pc>.<tailnet>.ts.net:8443` — właściciel wpisuje go w PWA, **nie** trafia do kodu ani repo.

## 1. Zasady wspólne
- Każde żądanie poza `OPTIONS`: `Authorization: Bearer <klucz>`; z ciałem także `Content-Type: application/json` (wymusza preflight). Wyjątek: `PUT /v1/context` dodatkowo `Content-Encoding: gzip` (§6); CORS `Access-Control-Allow-Headers: authorization, content-type, content-encoding`.
- Wagi zawsze w **kg** (liczba), PWA przelicza na jednostkę użytkownika. Czas: ms od epoki (liczba całkowita).
- Nieznane pola → 422. Błąd: `{"error":"<kod>","field":"<ścieżka>?"}`; kody: `unauthorized` 401, `forbidden` 403, `not_found` 404, `bad_json` 400, `too_large` 413, `unsupported_type` 415, `invalid` 422, `rate_limited` 429.
- Nagłówki odpowiedzi: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Vary: Origin`; CORS tylko dla `https://diamentox123.github.io`.

## 2. Endpointy
| Metoda i ścieżka | Ciało | Odpowiedź |
|---|---|---|
| `GET /v1/health` | — | `{"ok":true,"version":1}` |
| `PUT /v1/sessions/{sessionId}` | Snapshot (§3) | `{"stored":bool,"rev":n,"suggestions":[Suggestion…]}` (oczekujące) |
| `GET /v1/sessions/{sessionId}/suggestions` | — | `{"suggestions":[Suggestion…]}` (tylko `pending`) |
| `GET /v1/context` | — | `{"v":1,"generatedAt":ms,"hash":"<hex>","receivedAt":ms,"rows":{"workouts":23,…}}` albo 404 `not_found` (brak kontekstu) |
| `PUT /v1/context` | Kontekst gzip (§6) | `{"stored":bool,"generatedAt":ms,"hash":"<hex>"}` |
| `POST /v1/suggestions/{id}/decision` | `{"decision":"accepted"\|"rejected","decidedAt":ms}` | `{"ok":true}`; powtórka tej samej decyzji = 200 (idempotentne); inna decyzja po pierwszej = 409 |

`sessionId` = `w_` + `startedAt.toString(36)` (bez zmian w szkicu D-002). Wzorzec: `^[a-z0-9_-]{1,40}$`.

## 3. Snapshot (PWA → PC), zapisywany jako `live/current.json`
```
{ "v":1, "sessionId":"w_…", "rev": 17, "status":"active"|"ended",
  "name":"Push A", "startedAt": ms, "sentAt": ms, "notes":"≤500",
  "exercises":[ { "liveId":"le_…", "exerciseId":"wyciskanie-sztanga", "name":"≤80",
      "inputType":"…", "restSeconds":120, "notes":"≤500",
      "sets":[ { "setId":"ls_…", "type":"normal|warmup|drop|failure",
                 "weightKg":40|null, "reps":8|null, "rpe":8|null, "rir":2|null,
                 "durationSec":null, "distanceM":null, "done":true, "prev":"40 × 8"|null } ] } ] }
```
Limity: ≤ 30 ćwiczeń, ≤ 30 serii na ćwiczenie, `weightKg` 0–500, `reps` 0–1000, `rpe` 1–10, `rir` 0–10, ciało ≤ 64 KB. `rev` rośnie monotonicznie (licznik w outboxie). Odbiornik dopisuje do pliku `receivedAt` i aktualne propozycje z ich statusami (`suggestions`), żeby trener widział decyzje.

## 4. Suggestion (PC → PWA)
```
{ "id":"sg_…", "sessionId":"w_…", "liveId":"le_…", "setId":"ls_…"|null,
  "weightKg":42.5, "reps":8, "note":"≤140", "createdAt": ms,
  "status":"pending|accepted|rejected|superseded|expired" }
```
Źródło: plik w `suggestions/inbox/` zapisany przez `coach/suggest.mjs`; odbiornik sprawdza go (sesja aktywna, `liveId` i `setId` istnieją w ostatnim snapshocie, zakresy), przenosi do `suggestions/<sessionId>.json`, a zły plik do `suggestions/inbox/rejected/` z powodem. Najwyżej 1 `pending` na `liveId`; `expired` po 15 min albo po `status:"ended"`.

## 5. Pliki na PC (`%USERPROFILE%\.panda-coach\`)
- `.env`: `PANDA_COACH_KEY_SHA256`, `PANDA_COACH_TS_LOGIN` (opcjonalnie), `PANDA_COACH_PORT=4780`, `PANDA_COACH_ORIGIN=https://diamentox123.github.io`.
- `live/current.json` — ostatni snapshot (dla trenera i Dowódcy, narzędziem Read).
- `history/RRRR-MM-DD_<sessionId>.json` — snapshot końcowy z propozycjami.
- `suggestions/<sessionId>.json`, `suggestions/inbox/`, `logs/coach.log` (bez kluczy i ciał).
- `context/ctx-<generatedAt>.json.gz` — kontekst właściciela (§6), 3 najnowsze; `context/latest.json` — metadane jak w `GET /v1/context`. Trener czyta je tylko przez `node coach/context.mjs`.

## 6. Kontekst właściciela (PWA → PC), `PUT /v1/context`
Cel: trener widzi historię treningów, pomiary ciała, rutyny, własne ćwiczenia i ustawienia (spec §3.8–3.9, §4.1, D-014).

**Żądanie:** `Content-Type: application/json`, `Content-Encoding: gzip` (PWA: `CompressionStream("gzip")`), ciało = gzip z UTF-8 JSON:
```
{ "v":1, "generatedAt": ms, "hash":"<64 hex>",
  "tables": { "exercises":[…], "routines":[…], "routine_exercises":[…], "routine_sets":[…],
              "workouts":[…], "workout_exercises":[…], "workout_sets":[…],
              "personal_records":[…], "body_measurements":[…], "settings":[…] } }
```
- `tables` = dokładnie `exportData().tables` z `src/db/backup.ts` (kształt kopii JSON, kolumny jak w `src/db/schema.ts`, wagi w kg). Brakująca tabela = pusta; nadmiarowa nazwa → 422 `field: "tables.<nazwa>"`.
- `hash` = SHA-256 (hex, małe litery) z `JSON.stringify(tables)` w PWA; odbiornik liczy go z rozpakowanego ciała tak samo (`JSON.stringify(JSON.parse(...).tables)`) i przy różnicy → 422 `field: "hash"`.
- `generatedAt` = chwila zbudowania (ms, liczba całkowita), nie licznik — wyczyszczony `localStorage` nie blokuje kolejnych wysyłek.

**Limity i walidacja (kolejno):** brak `Content-Encoding: gzip` albo inny typ → 415; ciało skompresowane > 1 MB (1 048 576 B) → 413 bez czytania dalej; `gunzip` z `maxOutputLength` 16 MB (16 777 216 B) → przekroczenie 413, zły gzip lub JSON 400 `bad_json`; potem 422 z `field`: `v` ≠ 1, nieznane pole na górze, tabela nie tablicą albo > 100 000 wierszy, wiersz nie płaskim obiektem (klucze `^[a-z_]{1,40}$`, ≤ 30 kluczy, wartości `null`/bool/liczba skończona/tekst ≤ 2000 znaków). Uzasadnienie liczb: dziś 149 KB JSON / 10,5 KB gzip; prognoza 1 rok ok. 1,2 MB / 80 KB, 5 lat ok. 5,6 MB / 400 KB (spec §4.1). Pozostałe trasy: 64 KB bez zmian.

**Zapis:** `generatedAt` ≤ zapisanego albo ten sam `hash` → 200 `{"stored":false,…}` (bez pliku). Inaczej odbiornik zapisuje otrzymane bajty gzip atomowo (tymczasowy + `rename`) jako `context/ctx-<generatedAt>.json.gz`, potem `context/latest.json` (`v`, `generatedAt`, `hash`, `receivedAt`, `bytes`, `rows` — liczby wierszy, bez danych), kasuje starsze niż 3 najnowsze `ctx-*` i odpowiada 200 `{"stored":true,…}`. Log: tylko pola z K10.

**Odczyt przez trenera:** `node coach/context.mjs [--exercise <id>]… [--sessions 1–10] [--json] [--from <plik kopii>]` → skrót ≤ 6000 znaków (K29); `--purge` kasuje `context/`. Kody wyjścia: 0, 2 złe argumenty, 5 brak kontekstu.

**PWA:** outbox trzyma dla kontekstu tylko znacznik `{"kind":"context","since":ms}` (najwyżej 1) — treść budowana z SQLite w chwili wysyłki; wyzwalacze: start treningu (po `GET /v1/context`, gdy inny `hash` albo 404), „Zakończ”, zmiana bazy w trakcie treningu (debounce 10 s). Klucz i adres (`panda-coach-config`) nie należą do `tables` i nigdy nie trafiają do ciała.
