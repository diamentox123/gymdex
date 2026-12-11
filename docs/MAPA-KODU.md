# Mapa kodu — Panda Strength

Dziennik treningu siłowego w stylu Strong. Jedna baza kodu, dwa cele:

- **natywnie** — Expo SDK 54 / React Native (Expo Go, dev build na iPhone'a),
- **web/PWA** — ten sam kod przez react-native-web, instalowany z Safari („Dodaj do ekranu początkowego”), działa offline. Hosting: GitHub Pages pod `/gymdex` (repo `diamentox123/gymdex`); lokalny `master` idzie na zdalną gałąź `pwa`, workflow buduje z niej `gh-pages`. Zdalny `master` to stary, niezwiązany projekt — nigdy go nie nadpisuj.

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
- `lib/sound.web.ts` — dźwięk końca przerwy z Web Audio (oscylator, bez pliku).
- `lib/notifications.web.ts` — brak powiadomień systemowych; tylko w aplikacji.
- `lib/keep-awake.web.ts` — Wake Lock API z obsługą odmowy i ponownym przejęciem po powrocie na kartę.
- `lib/backup-io.web.ts` — import przez `<input type="file">` (Pliki/iCloud na iPhonie), eksport przez Web Share z plikiem albo pobranie.
- `hooks/use-color-scheme.web.ts` — z szablonu Expo.

## PWA i budowanie

- `app.json` → `web.output: "single"` (SPA, jeden `index.html`). `app.config.js` ustawia `experiments.baseUrl` z env `PWA_BASE_URL`.
- `scripts/build-web.mjs [base]` — czyści `dist/`, kopiuje sql.js, `expo export -p web`, potem `pwa-postbuild.mjs`.
- `scripts/pwa-postbuild.mjs` — wstrzykuje do `index.html` meta iOS (standalone, status bar, safe area), manifest, `apple-touch-icon`, rejestrację SW; tworzy `404.html` (= `index.html`, fallback SPA na GitHub Pages) i `.nojekyll` (inaczej Pages pomija katalog `_expo`); generuje `sw.js` z `sw-template.js`.
- **Service worker** (`scripts/sw-template.js`): precache wszystkich plików z `dist`, cache `panda-<hash treści>`; cache-first; nawigacje → `index.html` z cache (głębokie linki offline). Stare cache kasowane w `activate`. Nowa wersja instaluje się w tle i od razu się aktywuje (`skipWaiting` + `clients.claim`), ale otwarta strona dalej wykonuje stary bundle — nowy kod **działa od następnego uruchomienia/odświeżenia**. Celowo: na iOS PWA rzadko zamyka wszystkie okna, więc bez `skipWaiting` aktualizacja mogłaby czekać bardzo długo. Koszt: stara strona offline nie doczyta zasobu, którego nie załadowała wcześniej (dziś jeden bundle, 0 `import()`). Zapytania do innych domen (zdjęcia ćwiczeń z GitHuba) idą mimo SW — tylko online.
- Ikony: `assets/pwa/icon.svg` → `node scripts/gen-pwa-icons.mjs` (renderuje Playwrightem) → `public/icons/`.
- Manifest: `public/manifest.webmanifest` (ścieżki względne, działa pod dowolną bazą).

## Polecenia

| Cel | Polecenie |
|---|---|
| Dev natywny (Expo Go) | `npm start` |
| Dev web | `npm run web` |
| Testy | `npm test` (vitest) |
| Typy | `npm run typecheck` |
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
