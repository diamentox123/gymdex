# Mapa kodu — Panda Strength

Dziennik treningu siłowego w stylu Strong. Jedna baza kodu, dwa cele:

- **natywnie** — Expo SDK 54 / React Native (Expo Go, dev build na iPhone'a),
- **web/PWA** — ten sam kod przez react-native-web, instalowany z Safari („Dodaj do ekranu początkowego”), działa offline. Hosting: GitHub Pages pod `/gymdex` (repo `diamentox123/gymdex`, Actions buduje `gh-pages` z `master`). Stary projekt SideSource z dawnego `master` zachowany na gałęzi `backup/sidesource-78279f1` — nie usuwać.

Całość jest offline-first: brak serwera i kont, dane tylko na urządzeniu w SQLite.

## Obszary

| Obszar | Gdzie | Po co |
|---|---|---|
| Ekrany i trasy | `src/app/` (expo-router, pliki = trasy) | `(tabs)` = 5 zakładek; `workout/active` = trening na żywo; `routine/`, `exercise/`, `measurement/` = formularze modalne |
| UI | `src/components/` | wspólne prymitywy (`ui.tsx`), wykresy, wiersze serii treningu |
| Motyw | `src/theme/` | kolory jasny/ciemny, odstępy, promienie — `useTheme()` |
| Stan | `src/store/` (zustand) | `workout.ts` = aktywna sesja (do DB dopiero przy „Zakończ”; po każdej zmianie szkic przez zustand `persist` → `lib/draft-storage`: AsyncStorage natywnie, localStorage na web); `settings.ts` = ustawienia z tabeli `settings` |
| Dane | `src/db/` | schemat drizzle, tworzenie/migracje tabel, repozytoria zapytań, kopia zapasowa |
| Logika czysta | `src/lib/*.ts` | obliczenia (1RM, talerze, progresja, osiągnięcia, strength score), formatowanie, walidacja kopii — pokryte testami |
| Integracje platformy | `src/lib/` + warianty `.web.ts` | dźwięk, powiadomienia, haptyka, wake lock, pliki kopii |
| Dane statyczne | `src/data/` | biblioteka ćwiczeń i opisy techniki (seed bazy) |
| PWA | `public/`, `assets/pwa/`, `scripts/` | manifest, ikony, service worker, skrypty budowania |
| Trener na żywo (odbiornik T-1703, PWA T-1704) | `coach/` (odbiornik na PC) + `src/lib/coach-core.ts` (czysta logika, testy), `src/lib/coach-sync(.web).ts`, `CoachSuggestion.tsx`, `CoachSettings.tsx` | wysyłka trwającego treningu na PC przez Tailscale i propozycje trenera AI — spec `docs/spec.md`, API `docs/coach-api.md` |

## Warstwa danych — natywna vs web

Wspólne dla obu: `schema.ts` (drizzle), `bootstrap.ts` (DDL, migracje, seed ćwiczeń i ustawień), `repo-*.ts`, `backup.ts`. Kod aplikacji woła tylko `initDb()`, `getDb()` (drizzle) i `getRawDb()` (surowy SQL synchroniczny).

- **Natywnie** — `client.ts`: `expo-sqlite` (`openDatabaseSync`) + `drizzle-orm/expo-sqlite`. Plik bazy w sandboxie aplikacji.
- **Web** — `client.web.ts`: **sql.js** (SQLite w WASM, w pamięci, synchroniczny) + `drizzle-orm/sql-js`.
  - `web/sqljs-adapter.ts` udaje podzbiór API `SQLiteDatabase` z expo-sqlite (`execSync`, `runSync`, `getFirstSync`, `prepareSync`), więc `backup.ts` i `bootstrap.ts` działają bez zmian.
  - `web/persistence.ts` zapisuje **cały plik bazy** (`db.export()`) do IndexedDB: autozapis ok. 1,5 s po zmianie (wykrywanej przez `total_changes()`), oraz przy `visibilitychange`/`pagehide`. Przy starcie wczytuje bajty z IndexedDB (`openPersistentDb`). Prosi o `navigator.storage.persist()`.
  - Ochrona danych: błąd **odczytu** IDB → pusta baza **bez autozapisu** (nie nadpisze klucza `main`) i baner w UI; nieudany **zapis** → flaga `dirty` (bo `export()` zeruje `total_changes()`), ponowienie co interwał i baner. Stan dla UI: `web/storage-status.ts` (`useStorageStatus`, baner `components/StorageBanner.tsx`, pamięć trwała w Profilu).
  - Dlaczego nie expo-sqlite web: wymaga SharedArrayBuffer → nagłówków COOP/COEP, których GitHub Pages nie daje. Decyzja **D-001**.
  - sql.js ładowany jest tagiem `<script>` z `${EXPO_BASE_URL}/sqljs/` (jego bundle wymaga `fs`/`path`, których Metro nie ma). Pliki kopiuje `scripts/copy-sqljs.mjs` (postinstall i build) do `public/sqljs/` — katalog w `.gitignore`.

**Zmiana schematu:** nowa kolumna/tabela = wpis w `schema.ts` + idempotentna migracja w `bootstrap.ts` (wzór: `addColumn('ALTER TABLE …')`). Bez tego istniejące bazy na telefonach się rozjadą. Kopia zapasowa (`backup.ts`) eksportuje/importuje tabele po nazwach kolumn — nowe kolumny muszą mieć wartość domyślną, żeby stare kopie dalej się importowały.

## Kod tylko dla web

Zasada: **natywne ścieżki bez zmian**, wariant webowy w pliku obok z sufiksem `.web.ts` (Metro wybiera go sam na webie; vitest i tsc widzą wersję natywną). Drobne różnice wyglądu — `Platform.OS === 'web'` w miejscu użycia.

- `lib/web-setup.web.ts` — import z `app/_layout.tsx`: `Alert.alert` → `window.confirm`/`alert` (react-native-web ma pusty `Alert`), odblokowanie Web Audio pierwszym dotknięciem.
- `lib/sound.web.ts` — dźwięk końca przerwy z Web Audio (oscylator, bez pliku). Piknięcia 3-2-1 i głośność: `store/sound-prefs.ts` (zustand persist, klucz `panda-sound-prefs`, poza SQLite); logika sygnałów ze znacznika czasu: `lib/rest-timer.ts`; e2e: `scripts/e2e-rest-sound.mjs`.
- `lib/notifications.web.ts` — brak powiadomień systemowych; tylko w aplikacji.
- `lib/keep-awake.web.ts` — Wake Lock API z obsługą odmowy i ponownym przejęciem po powrocie na kartę.
- `lib/backup-io.web.ts` — import przez `<input type="file">` (Pliki/iCloud na iPhonie), eksport przez Web Share z plikiem albo pobranie.
- `hooks/use-color-scheme.web.ts` — z szablonu Expo.

## PWA i budowanie

- `app.json` → `web.output: "single"` (SPA, jeden `index.html`). `app.config.js` ustawia `experiments.baseUrl` z env `PWA_BASE_URL`.
- `scripts/build-web.mjs [base]` — czyści `dist/`, kopiuje sql.js, `expo export -p web`, potem `pwa-postbuild.mjs`.
- `scripts/pwa-postbuild.mjs` — wstrzykuje do `index.html` meta iOS (standalone, status bar, safe area), manifest, `apple-touch-icon`, rejestrację SW; tworzy `404.html` (= `index.html`, fallback SPA na GitHub Pages) i `.nojekyll` (inaczej Pages pomija katalog `_expo`); generuje `sw.js` z `sw-template.js`.
- **Service worker** (`scripts/sw-template.js`): precache wszystkich plików z `dist`, cache `panda-<hash treści>`; cache-first; nawigacje → `index.html` z cache (głębokie linki offline). Stare cache kasowane w `activate`. Nowa wersja instaluje się w tle i od razu się aktywuje (`skipWaiting` + `clients.claim`), ale otwarta strona dalej wykonuje stary bundle — nowy kod **działa od następnego uruchomienia/odświeżenia**. Po `controllerchange` strona przeładowuje się raz sama, ale **nie w trakcie treningu** (szkic `panda-workout-draft` z `active`) — wtedy czeka, aż trening się skończy (sprawdza co 3 s). Celowo: na iOS PWA rzadko zamyka wszystkie okna, więc bez `skipWaiting` aktualizacja mogłaby czekać bardzo długo. Koszt: stara strona offline nie doczyta zasobu, którego nie załadowała wcześniej (dziś jeden bundle, 0 `import()`). Zapytania do innych domen (zdjęcia ćwiczeń z GitHuba) idą mimo SW — tylko online.
- Ikony: `assets/pwa/icon.svg` → `node scripts/gen-pwa-icons.mjs` (renderuje Playwrightem) → `public/icons/`.
- Manifest: `public/manifest.webmanifest` (ścieżki względne, działa pod dowolną bazą).

## Trener na żywo (`docs/spec.md`, `docs/coach-api.md`, instalacja: `coach/README.md`)

- **Odbiornik `coach/`** — Node 22 tylko z modułów `node:` (zero zależności = zero łańcucha dostaw), słucha na `127.0.0.1:4780`; na zewnątrz wyłącznie przez `tailscale serve --https=8443` (tailnet only, osobny origin od HQ na 443). **Nigdy Funnel.** Nie jest częścią buildu PWA ani testów vitest (`node --test "coach/*.test.mjs"` — sam katalog `coach/` w Node 22 nie działa).
- **Dane i sekret poza repo**: `%USERPROFILE%\.panda-coach\` (`.env` z samym SHA-256 klucza, `live/current.json`, `history/`, `suggestions/`, `logs/`). Pełny adres `*.ts.net` nie trafia do repo — właściciel wpisuje go w PWA.
- **PWA**: tylko web (`coach-sync.web.ts`), natywny `coach-sync.ts` to pusty stub — Expo Go bez zmian. Wysyłka = pełny snapshot sesji z rosnącym `rev` (outbox w `localStorage` `panda-coach-outbox`, 1 stan na sesję), nie zdarzenia. `sessionId` liczony ze `startedAt`, więc kształt szkicu (D-002) się nie zmienia.
- **Podział PWA**: `coach-core.ts` = czysta logika bez DOM (normalizacja klucza D-009, walidacja adresu, `buildSnapshot`, `CoachOutbox` z wstrzykiwanym transportem, `acceptTarget`, `visibleSuggestions`) — tu dopisuj testy. `coach-sync.web.ts` = klej: subskrypcja `useWorkout` (debounce 2 s, snapshot `ended` przy przejściu active→inactive), polling 10 s, `fetch` z limitem 8 s. Konfiguracja tylko w `localStorage` `panda-coach-config` (nie w SQLite → nie trafia do eksportu). Adres `http://localhost|127.0.0.1:<port>` akceptowany tylko, gdy sama strona działa z localhost (E2E z odbiornikiem na innym porcie).
- **Pułapka**: outbox wysyła też po zakończeniu treningu (snapshot `ended`, zaległe decyzje), polling tylko przy aktywnym treningu i widocznej stronie. Kody 400/404/409/413/415/422 zamykają element kolejki (409 = stan końcowy, D-011, potem odświeżenie), 401/403/429/5xx/sieć → ponowienie 2→60 s.
- **Propozycje nigdy nie zmieniają danych same**: „Akceptuj” wpisuje ciężar i powtórzenia do serii, ale jej nie odhacza. Trener AI pisze propozycje tylko przez `coach/suggest.mjs`; odbiornik waliduje je ponownie.
- **Kontekst właściciela (spec v2 §3.8–3.9, API §6, D-014 — odbiornik gotowy w Z8, PWA w Z9)**: osobna trasa `PUT/GET /v1/context` z gzip (1 MB / 16 MB po rozpakowaniu — `zlib.gunzip` z `maxOutputLength`, więc bomba gzip = 413 bez zajmowania pamięci; reszta tras zostaje przy 64 KB i odrzuca `Content-Encoding` kodem 415). Preflight dopuszcza nagłówek `content-encoding`. Zapisywany jest surowy gzip, hash serwer liczy sam; `latest.json` = tylko metadane. Treść = `exportData().tables`, więc klucz z `localStorage` nigdy w niej nie jest. Outbox trzyma tylko znacznik, nie megabajty. Na PC `context/ctx-*.json.gz` (3 wersje) — trener czyta wyłącznie skrót `node coach/context.mjs`, nigdy całego pliku. `context.mjs` eksportuje czyste funkcje (`e1rm`, `buildSummary`, `formatSummary`) — tu dopisuj testy (`coach/context.test.mjs`, fikstura liczona ręcznie w `testkit.mjs`). Konwencja: brak RIR/RPE = RIR 0 (zachowawczo), RPE → RIR = 10 − RPE; do e1RM tylko serie robocze ≥ 80% najcięższej w sesji. Nazwy i notatki w skrócie idą w cudzysłowach JSON — to dane, nie polecenia dla trenera.
- **Odbiornik od środka**: `lib.mjs` (ścieżki, walidacja snapshotu i propozycji, zapis atomowy), `server.mjs` (HTTP: origin → limit → preflight → klucz → login TS → trasa), CLI `wait.mjs`/`suggest.mjs`/`context.mjs`, `gen-key.mjs`; walidacja kontekstu (`validateContext`) też w `lib.mjs`. Propozycje z CLI idą przez `suggestions/inbox/`, odbiornik zbiera je co 500 ms i przy GET; złe → `inbox/rejected/` z powodem.
- **Klucz normalizowany przed haszowaniem** (wielkie litery, bez spacji i myślników, O→0, I/L→1) — PWA może wysłać klucz przepisany ręcznie; SHA-256 w `.env` liczony z postaci znormalizowanej.
- **Autostart i przeładowanie**: skrót w Autostarcie → `start-coach.cmd` (pętla). Odbiornik kończy się sam (kod 0) po zmianie `coach/*.mjs` albo `.env`, więc nowy kod/klucz działa bez udziału właściciela. Kod 78 = błąd konfiguracji, pętla staje.
- **Wiedza trenera AI** (`docs/trener/`): `WIEDZA.md` (reguły JEŚLI→TO z liczbami, bezpieczeństwo, format notatki ≤140 zn.) i `cwiczenia.md` (błąd, wskazówka, krok kg dla każdego `id` z `src/data/exercises.ts`) — pracownik „trener” czyta je na starcie (D-007). To dokumenty, nie kod: dodając ćwiczenie do seeda, dopisz jego wiersz w `cwiczenia.md`. Danych właściciela (kopia `panda-backup*.json`, poza gitem) nie przenoś do tych plików.
- **Czat z trenerem w PWA (Z12b, API §7, D-016)**: przycisk `CoachChatFab` (na treningu wariant `header` w górnym pasku — pływający zasłaniał ✓ serii; w Profilu pływający) otwiera arkusz `CoachChatSheet` (`CoachChat.tsx`). Czysta logika czatu (identyfikator `cu_`, limit 280 zn. liczony w punktach kodowych, scalanie po `seq`, nieprzeczytane, `redFlagHint` → ramka 112) jest w `coach-core.ts` — tu dopisuj testy. Wiadomości wychodzące idą tym samym `CoachOutbox` (lista `chat` w `panda-coach-outbox`: maks. 5, TTL 10 min, ponowienie z tym samym `clientId`, 503 `trainer_offline` bez ponawiania). Wątek (≤50 wiadomości + `lastReadSeq`) w `localStorage` `panda-coach-chat`, czyszczony przy „Usuń klucz”. Polling: 10 s przy treningu, 3 s przy otwartym arkuszu, jeden GET przy wejściu w Profil — zawsze tylko przy widocznej stronie. „Online” wyłącznie po `GET /v1/chat` z `trainer.online === true`; 404/sieć/zła odpowiedź = „czat niedostępny”, a 404 na POST nie odrzuca wiadomości (czeka do TTL — starszy odbiornik bez trasy czatu).
- Pułapka (czat): treść od trenera to zwykły tekst — wyłącznie przez `ChatMessageText` (RN `Text`, bez linków i markdown); nie wstawiaj jej jako HTML. Test `chat-render.test.ts` renderuje przez react-native-web i to sprawdza.
- Kody wyjścia CLI: `wait` 0 nowy stan / 3 brak zmian / 4 koniec treningu / 2 złe argumenty; `suggest` 0 / 2; `context` 0 skrót / 5 brak kontekstu / 2 złe argumenty.
- Pułapka: na Windows `rename` nad otwartym plikiem rzuca EPERM/EBUSY — `writeJsonAtomic` ponawia do 20× co 25 ms.
- Pułapka: odpowiedź 413/401 przed doczytaniem ciała — odbiornik wyrzuca resztę ciała (do 2 MB, żeby 413 dla ciała tuż ponad 1 MB doszło do klienta) i zamyka połączenie; samo `req.destroy()` daje klientowi ECONNRESET zamiast kodu.
- Pułapka: plik pomocniczy testów nie może pasować do wzorca `test-*` Node (stąd `testkit.mjs`).
- Pułapka: klucz w `localStorage` widzi każda strona pod originem `diamentox123.github.io` (wszystkie repo Pages właściciela). Klucz i adres nie trafiają do kopii JSON.
- Pułapka: service worker nie może cache’ować odpowiedzi z `ts.net` (dziś obce domeny idą mimo SW — tak ma zostać).

## Polecenia

| Cel | Polecenie |
|---|---|
| Dev natywny (Expo Go) | `npm start` |
| Dev web | `npm run web` |
| Testy | `npm test` (vitest) |
| Typy | `npm run typecheck` |
| Testy odbiornika trenera | `node --test "coach/*.test.mjs"` |
| Instalacja trenera na PC (właściciel) | `powershell -ExecutionPolicy Bypass -File coach\owner-setup.ps1` |
| Build PWA pod GitHub Pages | `npm run build:pages` → `dist/` |
| Build PWA pod root domeny | `npm run build:web` |

Lokalny podgląd buildu `/gymdex`: serwer statyczny, który mapuje `/gymdex/*` na `dist/` i brakujące ścieżki na `404.html` (jak Pages). Offline testuj w DevTools (Network → Offline) po pierwszym wczytaniu.

## Testy

vitest (`vitest.config.ts`), środowisko node, bez renderowania komponentów:

- `src/lib/*.test.ts` — logika czysta.
- `src/db/backup.test.ts` — import/eksport kopii na prawdziwym SQLite (sql.js podstawiony za `./client`): nadpisanie, round-trip, odrzucenie złej kopii bez zmian, rollback, CSV. Fikstura `__fixtures__/backup-sample.ts` jest syntetyczna i odwzorowuje format prawdziwej kopii.
- `src/db/web/web-db.test.ts` — adapter sql.js, zapis do IndexedDB (`fake-indexeddb`), błąd odczytu bez nadpisania, flaga `dirty` i ponawianie zapisu.
- `src/store/workout-draft.test.ts` — szkic treningu przetrwa „restart” (`vi.resetModules`), repo i magazyn zamockowane.

## Konwencje

- Teksty dla użytkownika po polsku, kod i identyfikatory po angielsku.
- Wagi w bazie zawsze w kg; konwersja na lb tylko przy wyświetlaniu (`lib/format.ts`).
- Daty jako ms (integer) w SQLite.
- Dane właściciela (`panda-backup.json`, CSV) **nigdy w gicie** — są w `.gitignore`.

## Pułapki

- **Git Bash zamienia ścieżki** typu `/gymdex` w argumentach i zmiennych środowiskowych na `C:/Program Files/Git/gymdex`. Dlatego build idzie przez skrypt Node; przy wołaniu z Git Bash używaj `MSYS_NO_PATHCONV=1`.
- **CRLF**: repo ma pliki z CRLF (np. `app.json`). Skrypty edytujące pliki muszą zachować końce linii.
- **Pierwsze uruchomienie po wdrożeniu** pokazuje jeszcze starą wersję (cache-first) — to zamierzone.
- **`import.meta` w bundlu web = biały ekran** (skrypt nie jest modułem). `zustand/middleware` jest dlatego kierowany w `metro.config.js` na build CommonJS; nowa zależność z ESM i `import.meta` wymaga tego samego. Sprawdzenie: `grep -c import.meta dist/_expo/static/js/web/*.js` → 0.
- **Szkic treningu** (`panda-workout-draft`) jest poza SQLite — nie trafia do kopii JSON. Zmiana kształtu `WorkoutState` = podbicie `version` w `persist` (i ewentualnie `migrate`).
- **Safari może skasować dane witryny** (brak miejsca, czyszczenie danych, usunięcie ikony). Jedyne zabezpieczenie: regularny eksport kopii.
- Ostatnie ~1,5 s zmian może nie trafić do IndexedDB, jeśli strona zostanie zabita bez `visibilitychange`.
- Na webie pola `TextInput` w wierszu potrzebują `minWidth: 0`, inaczej rozpychają wiersz (szerokość wewnętrzna `<input>`).
- `react-native-web` ma pusty `Alert.alert` — bez `web-setup.web.ts` potwierdzenia po cichu nie działają.
