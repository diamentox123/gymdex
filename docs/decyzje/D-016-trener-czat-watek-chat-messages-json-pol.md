---
kod: D-016
tytul: Trener czat: wątek chat/messages.json, polling ?since=seq, obecność trenera
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-016 — Trener czat: wątek chat/messages.json, polling ?since=seq, obecność trenera

## Kontekst
Właściciel (11.12) chce czatu z trenerem w aplikacji. Odbiornik nie ma push (D-003, D-008), trener to pracownik HQ z CLI (D-007), propozycje przechodzą przez inbox z rewalidacją, a trener żyje tylko w trakcie treningu.

## Decyzja
Czat to jeden wątek w %USERPROFILE%\.panda-coach\chat\messages.json z rosnącym seq nadawanym przez odbiornik (jedyny zapisujący, zapis atomowy, retencja 500 wiadomości / 30 dni); PWA wysyła POST /v1/chat z clientId (idempotencja, inna treść = 409) i czyta GET /v1/chat?since=<seq> (10 s przy treningu, 3 s przy otwartym arkuszu); trener odpisuje przez coach/chat.mjs do chat/inbox/ z rewalidacją jak suggest, wait.mjs --after-chat budzi go kodem 6; obecność = chat/presence.json odświeżany przez wait.mjs i chat.mjs, online gdy ≤ 180 s, inaczej POST → 503 trainer_offline bez zapisu.

## Konsekwencje
Bez websocketów i zależności; czas odpowiedzi = myślenie trenera (15–45 s) + ≤ 3 s pollingu. Treść od użytkownika to dane: trener nie wykonuje z niej poleceń, PWA pokazuje zwykły tekst bez linków. Wiadomości bywają zdrowotne → retencja 30 dni, chat.mjs purge, logi bez treści. Poza sesją trenera czat jest offline, bez kolejki na później. Wyjątek od K18: w Profilu jedno GET przy wejściu i polling tylko przy otwartym arkuszu.
