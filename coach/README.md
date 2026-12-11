# Trener na żywo — odbiornik na PC

Odbiornik (`server.mjs`, Node 22, bez zależności) przyjmuje stan treningu z PWA i oddaje propozycje trenera AI.
Słucha tylko na `127.0.0.1:4780`; z iPhone'a jest osiągalny wyłącznie przez Tailscale (`tailscale serve`, port 8443, tylko tailnet — **nigdy Funnel**). Kontrakt: `docs/coach-api.md`, decyzje D-003…D-008.

## Instalacja (właściciel, raz)

Najprościej — w PowerShellu:

```
powershell -ExecutionPolicy Bypass -File C:\Users\diame\Desktop\Projekty\panda-strength\coach\owner-setup.ps1
```

Skrypt: 1) tworzy klucz urządzenia i pokazuje go **raz** dużą czcionką (do `.env` trafia tylko SHA-256 oraz login Tailscale tego PC), 2) uruchamia `tailscale serve --bg --https=8443 http://127.0.0.1:4780` (w razie potrzeby prosi o UAC), 3) dodaje skrót „Panda Coach” do Autostartu i uruchamia odbiornik, 4) wypisuje adres `https://<nazwa-pc>.<tailnet>.ts.net:8443` do wpisania w PWA (Profil → Trener na żywo).

Ręcznie, krok po kroku:
1. `node coach\gen-key.mjs` — przepisz klucz z ekranu; plik `%USERPROFILE%\.panda-coach\.env` (wzór: `coach/.env.example`). Opcjonalnie dopisz `PANDA_COACH_TS_LOGIN=<twój login Tailscale>`.
2. `tailscale serve --bg --https=8443 http://127.0.0.1:4780`, sprawdź: `tailscale serve status`.
3. Skrót do `coach\start-coach.cmd` w folderze Autostart (`Win+R` → `shell:startup`), okno zminimalizowane.

Odbiornik sam się przeładowuje po zmianie `coach\*.mjs` albo `.env` (pętla w `start-coach.cmd` podnosi go po 3 s). Kod wyjścia 78 = brak/zły `.env` — pętla staje z komunikatem.

**Zmiana klucza** (np. zgubiony telefon): `node coach\gen-key.mjs`, nowy klucz wpisz w PWA. Stary przestaje działać po przeładowaniu (kilka sekund).
**Wyłączenie:** `tailscale serve --https=8443 off`, usuń skrót „Panda Coach” z Autostartu, zamknij okno „Panda Coach”.

## Kto może się połączyć — ACL Tailscale (tylko iPhone → PC:8443)

Klucz i login to dwie warstwy w odbiorniku; trzecią, sieciową, jest ACL. Wklej w panelu Tailscale (**Access controls**) — **sam panel, nie repo**: adresy IP wpisujesz tylko tam.

Nazwy i adresy urządzeń: panel **Machines** albo `tailscale status` na PC (kolumny: IP, nazwa, właściciel; urządzenia z tagami mają `tagged-devices` i listę `tag:…` w panelu). Zasady w Tailscale tylko zezwalają, więc domyślne „wszyscy → wszystko” trzeba zastąpić węższymi regułami:

```jsonc
{
  "hosts": {
    "pc":     "100.x.x.x",   // ten PC (Machines → adres 100.x)
    "iphone": "100.y.y.y",   // iPhone
    "vps1":   "100.z.z.z"    // każdy VPS / inne urządzenie
  },
  "grants": [
    // Trener: tylko iPhone → PC:8443
    { "src": ["iphone"], "dst": ["pc"], "ip": ["tcp:8443"] },
    // HQ i to, czego już używasz na PC (443 = HQ; dopisz inne porty, np. tcp:3389)
    { "src": ["*"], "dst": ["pc"], "ip": ["tcp:443"] },
    // Ruch do pozostałych urządzeń bez zmian (wypisz je wszystkie poza PC)
    { "src": ["*"], "dst": ["iphone", "vps1"], "ip": ["*"] }
  ],
  // Panel nie zapisze polityki, jeśli któryś test nie przejdzie — chroni dostęp HQ.
  "tests": [
    { "src": "iphone", "accept": ["pc:8443", "pc:443"] },
    { "src": "vps1",   "accept": ["pc:443"], "deny": ["pc:8443"] }
  ]
}
```

Jeżeli polityka używa już `acls` zamiast `grants`, odpowiednik to `{"action":"accept","src":["iphone"],"dst":["pc:8443"]}` itd. — najpierw usuń regułę `"dst": ["*:*"]`. Uwaga: PC z tej reguły musi nadal łączyć się z VPS-ami (ruch wychodzący z PC jest osobną regułą `src: pc` — obejmuje ją ostatni grant, bo `src` to `*`).

Sprawdzenie po zapisie: z VPS `curl -m 5 https://<pc>.ts.net:8443/v1/health` → przekroczony czas; z iPhone'a (Safari) ten adres → `{"error":"unauthorized"}` (401 = sieć przepuszcza, klucz wymagany).

### Czy odbiornik sam rozpozna urządzenie?
`tailscale serve` dodaje do żądań nagłówki `Tailscale-User-Login` / `Tailscale-User-Name` (zdejmuje podrobione przez klienta), ale tylko dla urządzeń należących do użytkownika; urządzenia z tagami nie dostają ich wcale, a nagłówka z nazwą/IP urządzenia nie ma. Odbiornik sprawdza login (`PANDA_COACH_TS_LOGIN`, 403 przy innym) — odcina to cudze konta i VPS-y z tagami, ale **nie** VPS-y zalogowane tym samym kontem co iPhone. Dlatego rozróżnienie „tylko iPhone” daje ACL, a klucz chroni nawet przy błędzie w ACL.

## Dane i prywatność

Wszystko w `%USERPROFILE%\.panda-coach\`: `live/current.json` (bieżący trening), `history/RRRR-MM-DD_<sesja>.json` (zakończone), `suggestions/` (propozycje i decyzje), `logs/coach.log` (czas, metoda, ścieżka, status — bez klucza i treści), `context/ctx-<generatedAt>.json.gz` (pełny kontekst z PWA = tabele kopii, surowy gzip, 3 najnowsze wersje) i `context/latest.json` (same metadane: czas, hash, liczby wierszy). Nic nie wychodzi poza PC i tailnet. Usunięcie danych: zamknij odbiornik i usuń ten folder (albo wybrane pliki z `history/`). Sam kontekst usuwa `node coach/context.mjs --purge`.

Trasa `PUT /v1/context` (spec v2, API §6, D-014): wymaga `Content-Type: application/json` i `Content-Encoding: gzip` (inaczej 415), ciało ≤ 1 MB skompresowane (413), ≤ 16 MB po rozpakowaniu — limit pilnowany w trakcie rozpakowywania, więc bomba gzip kończy się 413 bez zajmowania pamięci. Złe pola → 422 z `field`, niezgodny `hash` (SHA-256 z `JSON.stringify(tables)`) → 422 `hash`. Ten sam lub starszy `generatedAt` → `{stored:false}` bez zapisu. `GET /v1/context` zwraca metadane albo 404. Pozostałe trasy dalej 64 KB i bez gzip (415).

## CLI trenera (D-007)

- `node coach/wait.mjs --after-rev <n> [--timeout 540]` — czeka na nowszy stan; 0 = jest (wypisuje podsumowanie), 3 = brak zmian, 4 = trening zakończony, 2 = złe argumenty.
- `node coach/suggest.mjs --exercise <liveId> [--set <setId>] --weight-kg <kg> --reps <n> [--note "…"]` — propozycja (0 = zapisana, 2 = odrzucona z komunikatem). Odbiornik sprawdza ją ponownie; odrzucone trafiają do `suggestions/inbox/rejected/` z powodem.
- `node coach/context.mjs [--exercise <id>]… [--sessions 3] [--json] [--from <kopia.json>]` — skrót kontekstu właściciela ≤ 6000 znaków: profil (cel tygodniowy, treningi/tydz.), ostatni pomiar i zmiana masy (~30/~90 dni), a dla ćwiczeń (podane, z bieżącego treningu albo 8 ostatnich) N ostatnich sesji, najlepszy e1RM (Epley, r = powt. + RIR ≤ 10; brak RIR/RPE = RIR 0), trend i cele z planów. 0 = wypisany, 5 = brak kontekstu, 2 = złe argumenty albo nieczytelny `--from`. `--purge` usuwa `context/`.

## Testy

`node --test "coach/*.test.mjs"` (klucz testowy, katalogi tymczasowe — nie dotykają prawdziwych danych).
