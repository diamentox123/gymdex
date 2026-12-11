# Ćwiczenia — błąd, wskazówka, krok kg

Dla każdego ćwiczenia z biblioteki aplikacji (`src/data/exercises.ts`, 107 pozycji; klucz = `exerciseId` w snapshocie).
Reguły progresji: `WIEDZA.md` §2–§5. Wskazówki z zewnętrznym celem uwagi (Grgic 2021, WIEDZA §11).
Oznaczenia źródła: **(heurystyka)** = praktyka trenerska bez źródła naukowego; inne = badanie z B-19.

Krok kg (kolumna „Krok”):
- **S** = sztanga 2,5 kg; **S5** = sztanga 2,5–5 kg (przysiad, martwy, hip thrust).
- **H** = hantle 2 kg na rękę (**H1** = 1–2 kg, małe hantle do izolacji); **K** = kettlebell 4 kg.
- **P** = 1 płytka stosu maszyny lub wyciągu (zwykle 2,5–5 kg; sprawdź w historii).
- **D** = dodatkowy ciężar 1,25–2,5 kg (`weighted_bodyweight`; 0 = bez obciążenia).
- **A** = pomoc maszyny −1 płytka (`assisted_bodyweight`: progres = MNIEJ kg).
- **R** = bez kg: `--weight-kg 0`, progres +1–2 powt.
- **—** = czas lub dystans: trener nie wysyła propozycji (suggest nie ma tych pól).
- Gdy krok > 10% ciężaru → zostaw kg, daj +1–2 powt. (WIEDZA §2.5).

## Klatka
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| wyciskanie-sztanga-lawka-plaska | odbijanie sztangi od klatki, unoszenie bioder | Ściągnij łopatki i pchnij sztangę do sufitu, stopy wbite w podłogę. | S | Noteboom 2024; Grgic 2021 |
| wyciskanie-sztanga-skos-gora | łokcie szeroko na 90°, odrywanie lędźwi | Opuść sztangę pod obojczyki i wypchnij ją w górę i lekko za siebie. | S | Noteboom 2024 |
| wyciskanie-sztanga-skos-dol | za krótki ruch, sztanga za wysoko na klatce | Dotknij dolnej części klatki i wypchnij sztangę nad barki. | S | (heurystyka) |
| wyciskanie-hantle-lawka-plaska | hantle się rozjeżdżają, płytki dół | Opuść hantle do linii klatki i wypchnij je łukiem ku sobie. | H | (heurystyka) |
| wyciskanie-hantle-skos-gora | łokcie za szeroko, barki uciekają do przodu | Łopatki w ławkę, wypchnij hantle nad brodę. | H | (heurystyka) |
| rozpietki-hantle | zginanie łokci w wyciskanie, za ciężko | Rozłóż ramiona jak do objęcia beczki i zamknij je nad klatką. | H1 | (heurystyka) |
| rozpietki-brama | szarpanie tułowiem, ciągnięcie rękami | Zbliż dłonie przed sobą, jak przy obejmowaniu drzewa, tułów nieruchomo. | P | (heurystyka) |
| wyciskanie-maszyna-klatka | barki do przodu, niepełny zakres | Plecy przy oparciu, odepchnij uchwyty od siebie do prawie prostych łokci. | P | (heurystyka) |
| butterfly-maszyna | odrywanie pleców, odbijanie w końcu ruchu | Złącz łokcie przed sobą powoli i zatrzymaj na sekundę. | P | (heurystyka) |
| pompki | opadające biodra, łokcie na boki | Ciało jak deska, odepchnij podłogę od siebie. | R | (heurystyka) |
| pompki-obciazone | opadające biodra pod obciążeniem | Odepchnij podłogę, biodra w linii z barkami. | D | (heurystyka) |
| dipy-klatka | za głęboko z barkami do przodu, bujanie | Pochyl tułów lekko i opuść się, aż ramię będzie równoległe do podłogi. | D | (heurystyka) |
| pullover-hantel | zginanie łokci, wyginanie lędźwi | Prowadź hantel łukiem za głowę przy lekko ugiętych łokciach, żebra w dół. | H | (heurystyka) |

## Plecy
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| martwy-ciag | zaokrąglone plecy, sztanga daleko od nóg | Odepchnij podłogę nogami, sztanga sunie po udach. | S5 | (heurystyka) |
| martwy-ciag-sumo | kolana do środka, biodra za wysoko | Rozepchnij podłogę stopami na boki i wstań ze sztangą przy ciele. | S5 | (heurystyka) |
| martwy-ciag-rumunski | zginanie kolan w przysiad, okrągłe plecy | Odsuń biodra do ściany za sobą, sztanga przy udach. | S | (heurystyka) |
| podciaganie | półruchy, bujanie | Zacznij z pełnego zwisu i przyciągnij łokcie do kieszeni. | D | (heurystyka) |
| podciaganie-podchwyt | wiszenie na barkach, broda zamiast klatki | Przyciągnij klatkę do drążka, łokcie w dół. | D | (heurystyka) |
| podciaganie-maszyna-asysta | szarpanie, niepełny zwis | Pełny zwis i przyciągnij łokcie do bioder. | A | (heurystyka) |
| sciaganie-drazka-gora | odchylanie się do tyłu i ciągnięcie tułowiem | Ściągnij drążek do górnej klatki, łokcie do kieszeni. | P | (heurystyka) |
| sciaganie-drazka-waski | kołysanie, za krótki ruch w górze | Pełne wyprostowanie w górze, potem łokcie w dół do żeber. | P | (heurystyka) |
| wioslowanie-sztanga | prostowanie tułowia w trakcie, szarpanie | Tułów nieruchomo, przyciągnij sztangę do pępka. | S | (heurystyka) |
| wioslowanie-hantel | skręcanie tułowia, ciągnięcie bicepsem | Prowadź łokieć do biodra, tułów równolegle do ławki. | H | (heurystyka) |
| wioslowanie-wyciag-dol | bujanie tułowiem w przód i tył | Siedź prosto i przyciągnij uchwyt do brzucha, łokcie za plecy. | P | (heurystyka) |
| wioslowanie-maszyna | odrywanie klatki od oparcia | Klatka przy oparciu, łokcie za siebie aż łopatki się zejdą. | P | (heurystyka) |
| wioslowanie-t-bar | okrągłe plecy, podrywanie biodrami | Klatka do przodu, przyciągnij uchwyt do dolnej klatki. | S | (heurystyka) |
| face-pull | ciągnięcie za nisko, zbyt ciężko | Ciągnij linę do czoła, rozsuwając dłonie na boki. | P | (heurystyka) |
| szrugsy-sztanga | krążenie barkami, zginanie łokci | Unieś barki prosto do uszu i zatrzymaj na sekundę. | S | (heurystyka) |
| szrugsy-hantle | krążenie barkami, za krótki ruch | Barki do uszu, ręce jak liny. | H | (heurystyka) |
| hiperekstensje | przeprost lędźwi w górze, szarpanie | Wstań do linii prostej ciała, nie wyżej. | D | (heurystyka) |

## Barki
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| wyciskanie-zolnierskie | odchylanie się, łokcie za plecami | Napnij brzuch i pchnij sztangę prosto do sufitu. | S | (heurystyka) |
| wyciskanie-hantle-barki | przeprost lędźwi, hantle zderzają się | Pchnij hantle w górę nad uszy, żebra w dół. | H | (heurystyka) |
| wyciskanie-arnold | za szybka rotacja, odchylanie tułowia | Obracaj dłonie płynnie w trakcie pchania w górę. | H | (heurystyka) |
| wyciskanie-maszyna-barki | odrywanie pleców, niepełny dół | Plecy przy oparciu, uchwyty od wysokości brody do góry. | P | (heurystyka) |
| unoszenie-bokiem-hantle | bujanie, unoszenie barków do uszu | Odsuń hantle na boki w stronę ścian, łokcie lekko ugięte. | H1 | (heurystyka) |
| unoszenie-bokiem-wyciag | ciągnięcie tułowiem | Prowadź dłoń szerokim łukiem w bok do wysokości barku. | P | (heurystyka) |
| unoszenie-przodem-hantle | bujanie tułowiem, za wysoko | Unieś hantle przed siebie do wysokości oczu, bez bujania. | H1 | (heurystyka) |
| odwrotne-rozpietki | ściąganie łopatek zamiast pracy tylnego barku | Rozsuń ręce na boki, jak przy rozsuwaniu zasłon. | H1 | (heurystyka) |
| reverse-pec-deck | ciągnięcie łopatkami, szarpanie | Odsuń uchwyty szeroko na boki, klatka przy oparciu. | P | (heurystyka) |
| unoszenie-bokiem-maszyna | unoszenie barków do uszu | Pchnij poduszki łokciami na boki do wysokości barków. | P | (heurystyka) |

## Biceps
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| uginanie-sztanga | bujanie tułowiem, łokcie do przodu | Łokcie przy bokach, unieś sztangę do barków bez bujania. | S | (heurystyka) |
| uginanie-sztanga-lamana | łokcie wędrują do przodu | Łokcie przy żebrach, prowadź gryf do brody. | S | (heurystyka) |
| uginanie-hantle | bujanie, niepełny dół | Pełny wyprost na dole i obróć małe palce do góry. | H1 | (heurystyka) |
| uginanie-mlotkowe | bujanie, łokcie do przodu | Kciuki do góry, unieś hantel jak młotek do barku. | H1 | (heurystyka) |
| uginanie-modlitewnik | odrywanie ramion od poduszki, opuszczanie bez kontroli | Ramiona na poduszce, opuszczaj powoli do prawie prostego łokcia. | S | (heurystyka) |
| uginanie-skosna-lawka | odrywanie pleców od ławki | Plecy przy ławce, ręce zwisają, unieś hantle bez przesuwania łokci. | H1 | (heurystyka) |
| uginanie-wyciag | odchylanie tułowia | Stań stabilnie i przyciągnij uchwyt do barków, łokcie w miejscu. | P | (heurystyka) |
| uginanie-koncentryczne | ruch barkiem zamiast łokciem | Łokieć oparty o udo, unieś hantel do barku. | H1 | (heurystyka) |

## Triceps
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| wyciskanie-waskim-chwytem | chwyt za wąski (nadgarstki), łokcie na boki | Chwyt na szerokość barków, łokcie przy tułowiu, pchnij do sufitu. | S | (heurystyka) |
| francuskie-sztanga | łokcie rozjeżdżają się na boki | Łokcie celują w sufit, opuść gryf do czoła. | S | (heurystyka) |
| francuskie-hantel | łokcie na boki, przeprost lędźwi | Łokcie przy głowie, wypchnij hantel w górę. | H1 | (heurystyka) |
| prostowanie-wyciag-drazek | łokcie odjeżdżają od tułowia, pchanie tułowiem | Łokcie przy bokach, dociśnij drążek do ud. | P | (heurystyka) |
| prostowanie-wyciag-lina | niepełny wyprost, ruch barkami | Rozsuń linę na dole na boki przy pełnym wyproście. | P | (heurystyka) |
| kickback | łokieć opada, bujanie | Ramię równolegle do podłogi, wyprostuj łokieć w tył. | H1 | (heurystyka) |
| dipy-triceps | za głęboko, barki do przodu | Opuść się do łokci pod kątem prostym, plecy blisko ławki. | D | (heurystyka) |
| pompki-diamentowe | biodra opadają, łokcie na boki | Łokcie przy tułowiu, odepchnij podłogę. | R | (heurystyka) |
| prostowanie-nad-glowa-wyciag | łokcie na boki, wyginanie lędźwi | Łokcie przy głowie, wyprostuj ręce przed siebie i w górę. | P | (heurystyka) |

## Przedramiona
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| uginanie-nadgarstkow | ruch przedramieniem, za ciężko | Przedramiona na udach, ruch tylko w nadgarstku. | S | (heurystyka) |
| uginanie-nadgarstkow-odwrotne | szarpanie, za ciężko | Unieś knykcie do góry powoli, przedramiona nieruchomo. | S | (heurystyka) |
| farmer-walk | garbienie się, drobne kroki | Barki w dół i do tyłu, idź spokojnie wysoko. | H | (heurystyka) |
| uginanie-mlotkowe-przedramie | bujanie tułowiem, nadgarstki zgięte | Nachwyt, prosty nadgarstek, unieś gryf do barków. | S | (heurystyka) |

## Nogi
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| przysiad-ze-sztanga | kolana uciekają do środka, okrągłe plecy na dole | Rozepchnij podłogę stopami i wstań, prowadząc kolana nad palce. | S5 | Grgic 2021 (fokus zewn.) |
| przysiad-przodem | łokcie opadają, tułów leci do przodu | Łokcie wysoko do przodu i wstań, pchając podłogę. | S | (heurystyka) |
| przysiad-hack | odrywanie pięt, płytki zakres | Pchnij platformę całą stopą, plecy przy oparciu. | P | (heurystyka) |
| wykroki-hantle | kolano zapada się do środka | Zrób długi krok i odepchnij podłogę przednią piętą. | H | (heurystyka) |
| wykroki-sztanga | chwianie się, krótki krok | Patrz przed siebie i odepchnij się przednią piętą do startu. | S | (heurystyka) |
| przysiad-bulgarski | stopa przednia za blisko, kolano do środka | Zejdź pionowo w dół i wypchnij podłogę przednią stopą. | H | (heurystyka) |
| wypychanie-suwnica | odrywanie bioder, blokowanie kolan na siłę | Pchnij platformę piętami, bez zatrzaskiwania kolan. | P | (heurystyka) |
| prostowanie-nog-maszyna | szarpanie, opuszczanie bez kontroli | Wyprostuj nogi do końca i opuszczaj w 2 sekundy. | P | (heurystyka) |
| uginanie-nog-lezac | unoszenie bioder z ławki | Biodra w ławkę, przyciągnij pięty do pośladków. | P | (heurystyka) |
| uginanie-nog-siedzac | odrywanie się od oparcia | Plecy przy oparciu, ściągnij pięty pod siedzisko. | P | (heurystyka) |
| przysiad-goblet | okrągłe plecy, pięty w górę | Trzymaj hantel przy klatce i rozepchnij kolana łokciami na dole. | H | (heurystyka) |
| martwy-ciag-na-prostych | okrągłe plecy, sztanga daleko | Odsuń biodra do tyłu, sztanga blisko nóg. | S | (heurystyka) |

## Pośladki
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| hip-thrust | przeprost lędźwi zamiast wyprostu bioder | Broda do klatki, pchnij biodra do sufitu i zatrzymaj. | S5 | (heurystyka) |
| glute-bridge | pchanie lędźwiami, stopy za daleko | Wciśnij pięty w podłogę i unieś biodra do linii ud. | S | (heurystyka) |
| odwodzenie-maszyna | szarpanie, opuszczanie bez kontroli | Rozepchnij poduszki na boki i wracaj powoli. | P | (heurystyka) |
| kickback-wyciag | wyginanie lędźwi, bujanie | Pchnij piętę w tył, tułów nieruchomo. | P | (heurystyka) |
| odwodzenie-stojac-guma | przechylanie tułowia | Stój prosto i odsuń stopę w bok bez przechylania się. | R | (heurystyka) |

## Łydki
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| wspiecia-stojac | sprężynowanie, płytki zakres | Opuść pięty nisko, zatrzymaj, potem wspnij się jak najwyżej. | P | (heurystyka) |
| wspiecia-siedzac | odbijanie, niepełny zakres | Pełne rozciągnięcie na dole i pauza na górze. | P | (heurystyka) |
| wspiecia-suwnica | zginanie kolan, płytki ruch | Kolana proste, pchnij platformę palcami do końca. | P | (heurystyka) |
| wspiecia-hantle | bujanie, płytki ruch | Pięty nisko z podwyższenia, wspnij się wysoko z pauzą. | H | (heurystyka) |

## Brzuch
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| brzuszki | ciągnięcie szyi rękami | Zbliż żebra do miednicy, broda luźno. | R | (heurystyka) |
| unoszenie-nog-wisz | bujanie, unoszenie tylko nóg bez miednicy | Podwiń miednicę i unieś kolana do klatki bez kołysania. | R | (heurystyka) |
| plank | opadające biodra albo biodra za wysoko | Ciało jak deska, wypchnij podłogę przedramionami. | — | (heurystyka) |
| plank-bok | opadające biodro | Unieś biodro tak, by ciało tworzyło prostą linię. | — | (heurystyka) |
| spiecia-wyciag | ruch biodrami zamiast zwijania tułowia | Zwiń tułów, prowadząc łokcie do kolan. | P | (heurystyka) |
| skrety-tulowia-wyciag | rotacja rękami zamiast tułowia | Obracaj tułów, ręce proste jak dźwignia. | P | (heurystyka) |
| russian-twist | ruch tylko rękami, okrągłe plecy | Obróć klatkę w bok, plecy proste. | R | (heurystyka) |
| rollout-kolko | zapadanie lędźwi | Napnij brzuch i wysuwaj kółko tylko tak daleko, jak plecy pozostają proste. | R | (heurystyka) |
| mountain-climbers | biodra w górze, płytkie kroki | Biodra nisko, przyciągaj kolana do klatki. | R | (heurystyka) |
| unoszenie-nog-lawka | odrywanie lędźwi od ławki | Lędźwie przy ławce, opuszczaj nogi tylko do momentu kontroli. | R | (heurystyka) |

## Cardio
Propozycji kg × powt. nie wysyłaj (`distance_duration`/`duration`); wskazówkę możesz dać tylko na pytanie.
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| bieg-bieznia | trzymanie się poręczy, za długi krok | Puść poręcze i stawiaj stopę pod biodrem. | — | (heurystyka) |
| rower-stacjonarny | siodełko za nisko | Ustaw siodełko tak, by kolano na dole było lekko ugięte. | — | (heurystyka) |
| orbitrek | opieranie się na uchwytach | Stój prosto, pracuj nogami i rękami równo. | — | (heurystyka) |
| wioslarz | ciągnięcie rękami przed nogami | Najpierw nogi, potem tułów, na końcu ręce. | — | (heurystyka) |
| skakanka | skakanie za wysoko, kręcenie barkami | Niskie podskoki, kręć skakanką nadgarstkami. | — | (heurystyka) |
| bieg-na-zewnatrz | lądowanie na pięcie z wyprostowanym kolanem | Krótszy krok, stopa ląduje pod biodrem. | — | (heurystyka) |
| spacer | garbienie się | Idź wyprostowany, ręce pracują swobodnie. | — | (heurystyka) |
| stairmaster | opieranie się na poręczach | Stań prosto i stawiaj całą stopę na stopniu. | — | (heurystyka) |

## Całe ciało
| exerciseId | Typowy błąd | Wskazówka (1 zdanie) | Krok | Źródło |
|---|---|---|---|---|
| thruster | wyciskanie rękami bez napędu nóg | Wybij się z przysiadu i przenieś pęd w sztangę nad głową. | S | (heurystyka) |
| clean | ciągnięcie rękami, za wczesne zgięcie łokci | Wyskocz biodrami i wejdź łokciami szybko pod sztangę. | S | (heurystyka) |
| snatch | sztanga odjeżdża od ciała | Sztanga przy ciele, wybij biodra i wejdź pod nią. | S | (heurystyka) |
| clean-and-jerk | wyciskanie zamiast podrzutu | Wybij nogami i wejdź pod sztangę z prostymi rękami. | S | (heurystyka) |
| kettlebell-swing | przysiad zamiast zawiasu biodrowego, unoszenie rękami | Strzel biodrami do przodu, ręce tylko prowadzą kettlebell. | K | (heurystyka) |
| burpees | opadające biodra w pompce | Wejdź w deskę z napiętym brzuchem i wyskocz w górę. | R | (heurystyka) |
| turkish-get-up | odrywanie wzroku od kettlebella, zgięty łokieć | Ręka prosta w górze, wzrok na kettlebellu w każdej fazie. | K | (heurystyka) |

## Ćwiczenie spoza listy (własne właściciela)
- Krok według `equipment` (tabela u góry); błąd i wskazówka — nie zgaduj, daj tylko kg × powt. i powód. (heurystyka)
