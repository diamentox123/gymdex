# Kontrakt API: odbiornik „trener na żywo” (v1)

Uzupełnienie `docs/spec.md` (kryteria K). Adres bazowy: `https://<pc>.<tailnet>.ts.net:8443` — właściciel wpisuje go w PWA, **nie** trafia do kodu ani repo.

## 1. Zasady wspólne
- Każde żądanie poza `OPTIONS`: `Authorization: Bearer <klucz>`; z ciałem także `Content-Type: application/json` (wymusza preflight).
- Wagi zawsze w **kg** (liczba), PWA przelicza na jednostkę użytkownika. Czas: ms od epoki (liczba całkowita).
- Nieznane pola → 422. Błąd: `{"error":"<kod>","field":"<ścieżka>?"}`; kody: `unauthorized` 401, `forbidden` 403, `not_found` 404, `bad_json` 400, `too_large` 413, `unsupported_type` 415, `invalid` 422, `rate_limited` 429.
- Nagłówki odpowiedzi: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Vary: Origin`; CORS tylko dla `https://diamentox123.github.io`.

## 2. Endpointy
| Metoda i ścieżka | Ciało | Odpowiedź |
|---|---|---|
| `GET /v1/health` | — | `{"ok":true,"version":1}` |
| `PUT /v1/sessions/{sessionId}` | Snapshot (§3) | `{"stored":bool,"rev":n,"suggestions":[Suggestion…]}` (oczekujące) |
| `GET /v1/sessions/{sessionId}/suggestions` | — | `{"suggestions":[Suggestion…]}` (tylko `pending`) |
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
