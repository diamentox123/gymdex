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
- **Dźwięk końca przerwy** zadziała po pierwszym dotknięciu ekranu w trakcie treningu (tak działa Safari). Przełącznik wyciszenia iPhone'a może go wyciszyć. Przy zablokowanym ekranie albo aplikacji w tle sygnał nie zagra, a przełącznik wyciszenia też go wycisza. Piknięcia 3-2-1 i głośność ustawisz w Profilu.
- **Wibracji nie ma** — Safari na iPhonie ich nie obsługuje.
- **Powiadomienia** o końcu przerwy pokazują się tylko w aplikacji, nie na zablokowanym ekranie.
- Ekran nie gaśnie w trakcie treningu (jeśli iOS na to pozwala).
- Przed zamknięciem aplikacji po treningu odczekaj chwilę na ekranie podsumowania — zapis trwa ok. 2 sekund.

## 5. Trener na żywo (opcjonalnie)

Panda może w trakcie treningu wysyłać serie do komputera z HQ, a trener AI podpowiada ciężar i powtórzenia.

1. **Profil → Trener na żywo.**
2. **Adres PC**: adres HQ z Tailscale (ten sam, którym otwierasz HQ na telefonie) z dopiskiem **`:8443`**, np. `https://nazwa-komputera.….ts.net:8443`.
3. **Klucz urządzenia**: przepisz ze zdjęcia/kartki z instalacji trenera (7 grup po 4 znaki; wielkość liter, spacje i myślniki nie mają znaczenia).
4. **Sprawdź połączenie** → ma być „Połączono” („Zły klucz” = popraw klucz, „Brak połączenia z PC” = włącz PC/Tailscale). Potem **Zapisz**.

W trakcie treningu pod ćwiczeniem może pojawić się karta **„Trener AI: 42,5 kg × 8”**:

- **Akceptuj** wpisuje ciężar i powtórzenia do następnej nieodhaczonej serii (albo dodaje serię). Serii **nie odhacza** — zrób to sam po wykonaniu.
- **Odrzuć** niczego nie zmienia.
- Karta znika sama po 15 minutach albo gdy trener da nowszą propozycję.

Bez internetu trening działa normalnie — dane poczekają i wyślą się same po powrocie zasięgu. **Usuń klucz** wyłącza wysyłkę. Klucz nie trafia do eksportu kopii.

## 6. Publikacja nowej wersji (dla właściciela)

**Publikacja = zwykły push na gałąź `deploy`** (bez force; master zostaje lokalny):

```
git checkout deploy && git merge --ff-only master && git push origin deploy && git checkout master
```

1. Push na `deploy` (albo `master`) uruchamia GitHub Actions („Deploy PWA”): sprawdza typy, uruchamia testy, buduje aplikację i publikuje ją na gałęzi `gh-pages`.
2. **Włączone 2026-12-11** (Settings → Pages → Source: Deploy from a branch → `gh-pages`, `/ (root)`). Przy nowym repo trzeba to ustawić raz, po pierwszym przebiegu Actions.
3. Po ok. 1–2 minutach nowa wersja jest pod adresem aplikacji.
