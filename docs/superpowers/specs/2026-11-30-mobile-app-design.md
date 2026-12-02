# Mobilná aplikácia: prvá verzia s ukážkovými dátami

Stav: schválený 2026-11-30, začína sa iPhonom.

Značky: **[zadanie]** povedal alebo vybral vlastník projektu, **[návrh]** je doplnené rozhodnutie, ktoré môže pri schvaľovaní zmeniť.

## Prečo

Relay dnes existuje len pre počítač. Vlastník sa spýtal, či by sa dala spraviť aj mobilná aplikácia, pozrel si maketu a server aj AI odložil na neskôr **[zadanie]**. Prvá verzia má byť aplikácia v telefóne s ukážkovými dátami **[zadanie]**.

Prvá verzia má overiť obrazovky a gestá ešte pred prácou na serveri **[návrh]**. Hlavné použitie na mobile zatiaľ nie je potvrdené. Návrh počíta s rýchlym vybavovaním pošty, ako v makete: prečítať, označiť ako Hotovo, pripomenúť, odpovedať **[návrh]**.

## Ciele

- Aplikáciu možno nainštalovať na iPhone a používať bez servera, účtu a internetu.
- Obrazovky používajú rozhranie `MailClient`. Neskoršia výmena ukážkových dát za server nemá vyžadovať ich prepísanie.
- Desktop a mobil majú spoločné pravidlá pre poštu a úlohy. Pravidlá sa nekopírujú.
- Správanie desktopu sa nezmení.

## Mimo rozsahu

- Skutočné účty, prihlásenie, pripojenie na server, IMAP ani SMTP z telefónu.
- AI v akejkoľvek podobe. Tlačidlo "Zhrnúť vlákno" v prvej verzii nie je **[zadanie: AI je TODO]**. AI obsah z ukážkových dát (zhrnutia, jednoriadkové zhrnutia, návrhy odpovedí, checklisty, texty AI pri úlohách) sa nezobrazuje. Vlákna a úlohy, ku ktorým patrí, zostávajú.
- Upozornenia vrátane zamknutej obrazovky z makety.
- Kalendár. Záložka z makety sa nezobrazuje, aby neviedla na prázdnu obrazovku **[návrh]**.
- Nastavenia, správa účtov, automatizácie, splity, štítky, presun do priečinka, prílohy, plánované odoslanie a preposielanie **[návrh]**.
- Android, iPad, otáčanie displeja na šírku, App Store a TestFlight **[návrh]**.

## Čomu sa vyhnúť

- Zmenšený desktop na malom displeji.
- Druhá kópia ukážkových dát, pravidiel pre poštu a úlohy alebo bezpečného zobrazenia HTML mailu.
- Dojem, že sa odoslal skutočný mail.
- Prvky, ktoré sa dajú stlačiť, ale nič nerobia.

## Obrazovky a správanie

Vzhľad vychádza z makety `design/prototype/mobile.html`. Maketa je vizuálny smer, nie schválený rozsah: pri rozdiele platí tento dokument. Navyše ukazuje kalendár, zhrnutie, upozornenia, tlačidlo "+" a názvy úloh. Editor, Hľadať a výbery účtu, priečinka a pripomienky v makete nie sú. Navrhne ich builder v rovnakom štýle a vlastník ich uvidí na snímkach v PR **[návrh]**.

Základ tvorí tmavá téma Relay, farby, font Inter a ikony z `@relay/ui`, spodná lišta a hlavné akcie v dosahu palca. Prvá verzia má len tmavú tému **[návrh]**. Vo všetkých obrazovkách je viditeľné, ale nenápadné označenie "Ukážkové dáta" **[návrh]**.

Spodná lišta má tri položky: **Pošta**, **Úlohy**, **Hľadať** **[návrh]**.

### Pošta

- Zoznam ukazuje odosielateľa, účet pri zobrazení Všetky účty, čas, predmet s Jira kľúčom, začiatok textu a neprečítaný stav.
- Doručená pošta má záložky podľa splitov v ukážkových dátach, s rovnakými názvami a rovnakým zaradením vlákien ako na desktope. Splity sa na mobile neupravujú.
- Výber vpravo hore prepína Všetky účty a jednotlivé účty. Platí aj pre Úlohy a Hľadať.
- Ťuknutie na nadpis otvorí výber priečinka: Doručená pošta, Pripomenuté, Hotovo, Archív, Odoslané **[návrh]**.
- Gestá fungujú iba v Doručenej pošte **[návrh]**:
  - potiahnutie doprava: **Hotovo**
  - potiahnutie doľava: výber pripomienky s rovnakými možnosťami ako `remindPresets`; po zatvorení výberu bez voľby sa riadok vráti
  - akcia sa vykoná po pustení za jasne viditeľnou hranicou, pri kratšom potiahnutí sa riadok vráti
  - zvislé posúvanie zoznamu nesmie spustiť gesto
- Po akcii sa zobrazí správa s možnosťou **Späť**, ktorá obnoví pôvodný stav vrátane neprečítaného. Desktop dnes pri Späť neprečítaný stav neobnovuje. Mobil po vrátení pôvodne neprečítaného vlákna zavolá aj `markUnread`, spoločné pravidlá sa nemenia. Platí to aj pre Späť pri úlohách. Ak zlyhá iba `markUnread`, vlákno zostane vrátené a zobrazí sa chyba **[návrh]**. Rovnaké akcie sú aj vo vlákne, gesto nie je jediná cesta.
- Pri dlhom zozname sa ďalšie vlákna načítavajú postupne cez kurzor z `ThreadPage`.

### Vlákno

- Zobrazuje predmet, účet a správy. Staršie správy sú zbalené a dajú sa rozbaliť, posledná je otvorená. Otvorenie označí vlákno ako prečítané podľa rovnakého pravidla ako na desktope.
- Dolnú lištu určuje stav vlákna, nie miesto, odkiaľ sa otvorilo **[návrh]**:
  - `inbox`: **Hotovo**, **Pripomenúť**, **Odpovedať**
  - `reminder`: **Vrátiť do Doručenej pošty** (`cancelReminder`), **Odpovedať**
  - `done` (Hotovo, Archív aj vlákna v priečinkoch): **Vrátiť do Doručenej pošty** (`undone`), **Odpovedať**
  - vlákno, v ktorom sú všetky správy z vlastných účtov: len **Odpovedať**, bez ohľadu na stav
- Jediná výnimka podľa miesta: vlákno otvorené z Úloh má Hotovo s rovnakým správaním ako zaškrtnutie v zozname, teda dokončí aj úlohy.
- Hotovo, Pripomenúť a Vrátiť vrátia používateľa na obrazovku, z ktorej prišiel, a ponúknu Späť **[návrh]**.
- HTML mail používa rovnakú ochranu ako desktop: izolovaný rám, CSP, žiadne skripty a obrázky z internetu zablokované do súhlasu. Mail široký pre počítač sa prispôsobí šírke displeja.
- Odkaz z mailu sa otvorí v systémovom prehliadači. Nikdy nenahradí obsah aplikácie.

### Odpoveď a nový mail

- Odpovedať otvorí editor s príjemcom, predmetom a účtom vyplneným rovnako ako `buildReplyDraft`.
- Tlačidlo na písanie v Pošte otvorí nový mail. Odosielateľ je vybraný účet, pri Všetkých účtoch hlavný účet, a dá sa zmeniť.
- Editor má polia Od, Komu, Predmet a čistý text. Komu prijíma viac adries. Kópia a skrytá kópia nie sú v prvej verzii **[návrh]**.
- Platí rovnaká validácia adries ako na desktope. Nevalidný alebo chýbajúci príjemca zastaví odoslanie s vysvetlením pri poli. Prázdny predmet je povolený.
- Odoslanie prejde cez ukážkové dáta a mail sa objaví v Odoslaných. Správa znie "Ukážka: mail sa nikam neodoslal" a počas rovnakého času ako na desktope ponúka Späť, ktoré vráti rozpísaný text do editora. Po odoslaní sa používateľ vráti na obrazovku, z ktorej vlákno alebo nový mail otvoril. Ak aplikácia prejde do pozadia, čakajúce odoslanie sa dokončí hneď.
- Odpoveď po uplynutí času na Späť vlákno archivuje rovnako ako na desktope (`archive`, nie `done`). Vlákno je potom v Archíve a v Odoslaných. Odpoveď z pripomenutého vlákna zruší pripomienku a vlákno s otvorenými úlohami zmizne z Úloh, rovnako ako na desktope **[návrh]**. Nový mail nič nearchivuje.
- Zatvorenie editora so zmeneným textom sa spýta, či pokračovať v písaní alebo text zahodiť. Koncepty sa neukladajú **[návrh]**.
- Klávesnica nesmie zakryť písané pole ani tlačidlo Odoslať.

### Úlohy

- Jeden riadok je jedno vlákno, nie jedna úloha. Zobrazujú sa rovnaké vlákna v rovnakom poradí ako v "Moje úlohy" na desktope: vlákna v Doručenej pošte s aspoň jednou otvorenou úlohou, v skupinách podľa najdôležitejšej z nich. Prázdne skupiny sa nezobrazujú.
- Hlavný text riadku je predmet mailu s Jira kľúčom, pod ním je odosielateľ a čas **[návrh]**. Názvy úloh z makety (`task.title`), text AI (`aiWhat`) ani úlohy bez mailu sa nezobrazujú. Vlákna s úlohami vytvorenými AI v zozname zostávajú.
- Ťuknutie na riadok otvorí vlákno. Zaškrtnutie použije rovnaké pravidlá ako `completeThread`: dokončí všetky otvorené úlohy vlákna, presunie ho do Hotovo a ponúkne Späť vrátane návratu po čiastočnej chybe.
- Priorita sa iba zobrazuje. Vytváranie a úprava úloh nie sú v prvej verzii, preto sa tlačidlo "+" z makety nezobrazuje **[návrh]**.

### Hľadať

- Hľadá v ukážkových dátach cez `listThreads` s `q` a `everywhere`, v rozsahu vybraného účtu. Výsledky majú rovnaké riadky ako Pošta, bez gest. Filtre, posledné hľadania ani hľadanie na serveri nie sú v prvej verzii **[návrh]**.

### Spoločné pravidlá

- Dáta sú len v pamäti. Zatvorenie aplikácie, aj jej ukončenie systémom, obnoví pôvodnú ukážku **[návrh]**.
- Každý zoznam má stav pri načítaní, prázdny stav a chybu s tlačidlom Skúsiť znova.
- Návrat z vlákna zachová záložku a pozíciu v zozname. Funguje tlačidlo Späť aj systémové gesto od ľavého okraja a nesmie sa pobiť s gestom riadku.
- Dotykové plochy majú aspoň 44 x 44 bodov. Rešpektujú sa bezpečné okraje displeja a obmedzenie animácií. Ovládacie prvky majú názvy pre VoiceOver a akcie gest sú dostupné aj cez VoiceOver.
- Aplikácia sama nerobí žiadne sieťové požiadavky. Výnimkou sú obrázky v maile po súhlase. Font aj ikony sú súčasťou aplikácie.

## Obmedzenia

- Platia pravidlá z `CLAUDE.md` a `docs/ARCHITECTURE.md`: TypeScript strict, SOLID, súbory ideálne do 150 riadkov, žiadne `any`, `else` ani komentáre, slovenské texty s diakritikou a len obyčajný spojovník.
- Nemení sa `@relay/engine`, server, API, databáza ani uložené nastavenia.
- Na vývojovom počítači je Xcode 27.2, simulátory iPhonu a CocoaPods. Java a Android SDK tam nie sú.
- Vývoj a overenie prebiehajú v simulátore. Inštalácia do vlastného iPhonu vyžaduje podpísanie cez Apple účet vlastníka v Xcode. Bezplatný účet stačí na osobné skúšanie, ale inštaláciu treba pravidelne obnovovať.
- Nesmú vzniknúť závislosti medzi `apps/mobile` a `apps/desktop`. Balíky nesmú importovať z aplikácií, pravidlo v `packages/config/eslint/boundaries.js` sa rozšíri o `@relay/mobile`.

## Prístupy

### Odkiaľ mobil získa dáta

1. **Ukážkové dáta (vybrané, [zadanie])**: najrýchlejšie overí ovládanie a obrazovky zostanú aj po pripojení servera. Nezobrazí skutočnú poštu.
2. Priame pripojenie telefónu k pošte: zobrazí skutočnú poštu, ale potrebuje natívny IMAP a SMTP, databázu a bezpečné prihlásenie. Úlohy a pripomienky by sa s Macom nesynchronizovali a časť práce by po prechode na server nebola potrebná.

### Technológia

1. **React a Capacitor ([návrh], odporúčané vlastníkovi pred výberom prvej verzie)**: využije spoločný TypeScript a React kód a neskôr umožní upozornenia a bezpečné uloženie prihlásenia.
2. Webová aplikácia na ploche (PWA): menej práce, ale na iPhone slabšie upozornenia.
3. React Native: najprirodzenejšie ovládanie, ale celé rozhranie nanovo.

### Zdieľanie kódu

1. **Nový balík `@relay/client` [návrh]**: spoločná klientska vrstva, ktorú používa desktop aj mobil. Vyžaduje opatrné presunutie existujúceho kódu.
2. Druhý vstup v `apps/desktop`: na začiatku menej zmien, ale mobil by závisel na desktopovej aplikácii a jej štýloch.
3. Kópia kódu pre mobil: rýchly začiatok, ale pravidlá by sa časom rozišli.

## Architektúra

```
apps/mobile (React + Vite + Capacitor, iOS) --+
                                              +--> @relay/client --> @relay/shared
apps/desktop (renderer) ----------------------+
apps/mobile a apps/desktop --> @relay/ui
```

- `packages/client` (`@relay/client`) obsahuje rozhrania `MailClient` a súvisiacich klientov, klientske chyby, udalosti, ukážkového klienta s dátami a spoločné pravidlá pre obe aplikácie: dokončenie úlohy, možnosti pripomienky, skupiny priorít, prípravu odpovede, validáciu príjemcov, odložené odoslanie a prípravu bezpečného HTML mailu.
- Spoločná je aj práca s cache TanStack Query: kľúče, načítanie vlákien a úloh, akcie nad vláknami a spracovanie udalostí. Hooky dostanú klienta z malého React kontextu v balíku. Nesmú závisieť na `Platform`, `SessionController`, UI stave desktopu ani jeho hláseniach. Aplikácia si hlásenia a navigáciu rieši sama.
- V desktope zostávajú `LocalMailClient` (IPC), `Platform`, `SessionController`, desktopová navigácia, klávesové skratky, CSS a obrazovky. Zostáva tam zatiaľ aj `RemoteMailClient`, presunie sa pri pripájaní servera. Bude používať rozhranie z `@relay/client`.
- `apps/mobile` má vlastné obrazovky, gestá, navigáciu a miesto, kde sa skladajú závislosti. Iba tam sa vytvára `createDemoMailClient`. Natívne funkcie, napríklad otvorenie odkazu, sú za rozhraním, aby obrazovky nevolali Capacitor priamo.
- iOS projekt je súčasťou repozitára. Vygenerované webové súbory, závislosti a osobné podpisové údaje nie sú.
- `docs/ARCHITECTURE.md` sa doplní o mobil, nový balík a pravidlá závislostí.

## Poradie práce

Veľkosť: väčší projekt v troch samostatne overiteľných PR. Automatické vydávanie mobilnej aplikácie nie je súčasťou.

1. **Spoločný balík**: presun kódu bez zmeny správania desktopu. Existujúce testy sa zachovajú, menia sa len importy a umiestnenie. Ďalšia časť začne, až keď desktop prejde všetkými kontrolami.
2. **Základ mobilu a Pošta**: iOS obal, navigácia, zoznam, účty, priečinky, gestá a vlákno.
3. **Písanie, Úlohy a Hľadať**: zvyšné obrazovky a dokončenie prístupnosti.

## Overenie

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` a `pnpm test` pre celý projekt. CI spúšťa kontroly aj pre nový balík a mobilnú aplikáciu, bez zostavenia iOS.
- Testy obrazoviek používajú skutočný ukážkový klient a skutočnú cache. Vlastné služby sa nemockujú. Pokryjú gestá a ich zrušenie, Späť vrátane neprečítaného stavu, zmenu účtu, akcie pre každý stav vlákna, odpoveď s archivovaním, dokončenie úlohy, hľadanie a skrytie AI obsahu.
- Testy overia blokovanie obrázkov a skriptov v HTML maile aj to, že odkaz neopustí aplikáciu inak ako cez systémový prehliadač.
- Zostavenie a spustenie v simulátore iPhonu je potrebné, lebo výsledkom je mobilná aplikácia. Kontroluje sa malý aj veľký iPhone: gestá a posúvanie, systémové Späť, klávesnica, bezpečné okraje, HTML mail, odkazy a VoiceOver. Inštaláciu na vlastný iPhone overí vlastník.

## TODO po prvej verzii

Server a AI sú odložené **[zadanie]**. Poradie je **[návrh]**. Každý bod dostane vlastný návrh.

1. **Server**: spustiť ho, bezpečne sprístupniť mimo domácej siete a prepnúť Mac na synchronizáciu.
2. **Mobil so serverom**: presunúť `RemoteMailClient` do spoločného balíka, pridať iOS medzi typy zariadení (`DevicePlatform`), doplniť prihlásenie, uložiť tokeny do Keychainu, napojiť skutočnú poštu a rozhodnúť o offline režime.
   Ukážkové dáta odpovedajú hneď, preto sa tieto situácie v prvej verzii neprejavia alebo ich nemožno overiť. Pri napojení skutočnej pošty treba vyriešiť:
   - [ ] **Správy a Späť:** každá správa s tlačidlom Späť má vlastnú kartu a vlastný čas a nová akcia s tým istým vláknom ju nahradí. Pri pomalom serveri treba overiť, či sú pravidlá pre zlyhanie akcie, odloženú chybu a najviac tri karty zrozumiteľné, a rozhodnúť, či staršia chyba zo servera nemá mať prednosť.
   - [ ] **Súbežné obnovovanie:** `markRead` môže zrušiť práve bežiace obnovenie vlákna, pri pomalej požiadavke sa v zozname môže znovu objaviť už vybavený riadok a po presune sa vlákno môže omylom zobraziť ako neexistujúce.
   - [ ] **Účty, splity a stránkovanie:** ošetriť odstránenie účtu alebo splitu počas načítavania, zabrániť dvojitému načítaniu tej istej stránky a umožniť zopakovať načítanie účtov a splitov, keď zlyhá.
   - [ ] **Časový limit požiadaviek:** požiadavka, ktorá sa nikdy neskončí, nesmie blokovať aplikáciu. Napríklad dokončenie úlohy čaká na staršiu akciu s tým istým vláknom. Ak sa tá neskončí, riadok zostane skrytý až do reštartu aplikácie.
   - [ ] **Skutočné newslettery:** overiť interaktívne maily, náhľadové obrázky videí, maily s obrázkami len v SVG a HTML, ktoré sa ani po opakovanom čistení neustáli. Bezpečné čistenie môže časť obsahu odstrániť, nechať obrázky zablokované bez otázky na súhlas alebo namiesto formátovaného mailu zobraziť obyčajný text. Veľmi široké maily sa zmenšia tak, že majú veľmi malý text. Treba rozhodnúť, ako ho bude možné zväčšiť.
   - [ ] **Príprava mailu:** čistiť a pripravovať HTML mimo hlavného vlákna a s časovým limitom, aby veľký mail nezasekol aplikáciu.
   - [ ] **Účty pred odoslaním:** pred každým odoslaním sa znovu načítajú účty, aby sa overilo, že účet odosielateľa stále existuje. Odpoveď navyše pred archivovaním znovu načíta vlákno, aby nezrušila pripomienku nastavenú počas času na Späť. Pripomienka nastavená a dokončená práve počas tohto načítania sa pri serveri ešte môže stratiť. Na serveri sú to požiadavky navyše pri každom maile. Treba rozhodnúť, či ich ponechať, alebo nechať overenie na server.
   - [ ] **Neisté odoslanie:** ak sa spojenie preruší počas odosielania, aplikácia nevie, či server mail prijal. Opätovné odoslanie z Neodoslaného mailu potom môže mail doručiť dvakrát. Každé odoslanie preto potrebuje stály identifikátor.
   - [ ] **Odpoveď z iného účtu:** odpoveď odoslaná z iného účtu sa v Odoslaných zobrazí pod účtom vlákna. Treba rozhodnúť, ako sa to má správať pri skutočných účtoch.
3. **Upozornenia**: posielať ich zo servera s akciami Hotovo, Pripomenúť a Odpovedať. Vyžaduje platený Apple Developer účet.
4. **AI na serveri**: zhrnutie vlákna len po kliknutí, nikdy automaticky. Claude Code ani Codex CLI v mobile nebežia.
5. **Ďalšie možnosti**: Android (vrátane vývojových nástrojov a typu zariadenia), kalendár, koncepty, prílohy, úprava úloh, ďalšie témy a App Store.

## Na builderovi

- Presné rozdelenie súborov a exportov v `@relay/client`, ak platia uvedené závislosti a desktop sa nezmení.
- Presné verzie Capacitoru a doplnkov, dočasný bundle ID pre vývoj a spôsob integrácie s Xcode. Verzie sa uvedú presne a overí sa ich kompatibilita s Xcode 27.2.
- Implementácia navigácie a gest, presná hranica potiahnutia, animácie a drobné texty.
- Rozdelenie testov medzi `packages/client`, `apps/desktop` a `apps/mobile` bez straty pokrytia.
