# Panda Strength na iPhonie (bez App Store)

Aplikacja działa w Safari jak zwykła aplikacja — z ikoną na ekranie, na pełnym ekranie i **bez internetu**.

**Adres:** https://diamentox123.github.io/gymdex/

## 1. Instalacja (raz)

1. Otwórz adres w **Safari** (nie w Chrome — tylko Safari umie dodać aplikację).
2. Poczekaj, aż pokaże się ekran „Trening”.
3. Dotknij **Udostępnij** (kwadrat ze strzałką w górę, na dole ekranu).
4. Przewiń i wybierz **Dodaj do ekranu początkowego** → **Dodaj**.
5. Od teraz otwieraj Pandę **ikoną z ekranu początkowego**, nie z Safari.

Po pierwszym otwarciu aplikacja działa też w trybie samolotowym. Tylko zdjęcia ćwiczeń potrzebują internetu.

## 2. Przeniesienie danych (import kopii)

1. Zapisz plik kopii (np. `panda-backup.json`) w aplikacji **Pliki** albo na iCloud Drive.
2. W Pandzie: **Profil → Importuj z pliku (.json)** → wybierz plik.
3. Potwierdź „Zastąpić wszystkie dane?” — obecne dane w Pandzie zostaną zastąpione kopią.

## 3. Kopia zapasowa (eksport) — rób co tydzień

1. **Profil → Eksportuj dane (JSON)**.
2. W arkuszu wybierz **Zachowaj w Plikach** (najlepiej iCloud Drive).

Dlaczego regularnie: dane są tylko w telefonie, w pamięci Safari. Usunięcie ikony z ekranu, „Wyczyść historię i dane witryn” w ustawieniach Safari albo brak miejsca na telefonie mogą je skasować. Plik kopii to jedyne zabezpieczenie.

## 4. Dobrze wiedzieć

- **Nowa wersja** aplikacji pobiera się sama w tle i od razu zastępuje starą w pamięci podręcznej, ale otwarty ekran działa dalej na starej wersji — nowa pojawi się przy **następnym** otwarciu (albo po odświeżeniu).
- **Przerwany trening wraca.** Trwający trening zapisuje się w telefonie po każdej zmianie. Gdy iPhone zamknie aplikację w tle, po ponownym otwarciu zobaczysz „Trening w toku” i wrócisz do niego.
- **Komunikat o błędzie zapisu** na górze ekranu: gdy pamięć telefonu odmówi zapisu, aplikacja ponawia go sama — wtedy od razu zrób eksport kopii. Gdy nie uda się wczytać danych, aplikacja nic nie zapisuje (żeby ich nie nadpisać) — zamknij ją i otwórz ponownie.
- **Profil → Dane** pokazuje, czy Safari przyznało pamięć trwałą (dane nie znikną przy braku miejsca).
- **Dźwięk końca przerwy** zadziała po pierwszym dotknięciu ekranu w trakcie treningu (tak działa Safari). Przełącznik wyciszenia iPhone'a może go wyciszyć.
- **Wibracji nie ma** — Safari na iPhonie ich nie obsługuje.
- **Powiadomienia** o końcu przerwy pokazują się tylko w aplikacji, nie na zablokowanym ekranie.
- Ekran nie gaśnie w trakcie treningu (jeśli iOS na to pozwala).
- Przed zamknięciem aplikacji po treningu odczekaj chwilę na ekranie podsumowania — zapis trwa ok. 2 sekund.

## 5. Publikacja nowej wersji (dla właściciela)

1. Wypchnij zmiany na gałąź `pwa` (`git push origin master:pwa`). GitHub Actions („Deploy PWA”) sprawdza typy, uruchamia testy, buduje aplikację i publikuje ją na gałęzi `gh-pages`. Gałęzi `master` w repo `gymdex` nie ruszaj — to stary projekt.
2. **Raz, przy pierwszej publikacji:** w repozytorium na GitHubie **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages`, folder `/ (root)` → Save**.
3. Po ok. 1–2 minutach nowa wersja jest pod adresem aplikacji.
