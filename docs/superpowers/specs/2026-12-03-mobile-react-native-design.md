# Mobilná aplikácia v React Native s lokálnym režimom - návrh

Stav: návrh na schválenie. Nadväzuje na `2026-11-30-mobile-app-design.md` (prvá verzia s ukážkovými dátami v Capacitore). Pri rozdiele platí tento dokument.

Značky: **[zadanie]** rozhodol vlastník, **[návrh]** rozhodol autor návrhu a vlastník to môže zmeniť, **[builder]** nechané na implementáciu.

## Prečo

Mobil má byť plnohodnotný poštový klient v duchu Superhumanu s vylepšeniami Relay **[zadanie]**. Človek si aplikáciu nainštaluje, zadá server prichádzajúcej a odchádzajúcej pošty alebo sa prihlási cez Gmail a pošta funguje **[zadanie]**.

Relay sľubuje na `relay.codevo.app`, že codevo neprevádzkuje servery, ktoré prijímajú alebo ukladajú poštu. Mobil napojený na server codevo by ten sľub porušil. Preto mobil pracuje v lokálnom režime ako desktop: priamo s IMAP a SMTP, s databázou v telefóne a bez servera Relay **[zadanie]**.

Každé zariadenie je samostatné. V iPhone si človek nastaví účty, aké chce. Údaje Relay (úlohy, Hotovo, pripomienky, splity) sa medzi Macom a telefónom nesynchronizujú **[zadanie]**. Stav, ktorý pozná IMAP (prečítané, priečinky, vlajky), sa zosynchronizuje cez poštový server sám.

Mobil prechádza z Capacitoru na React Native, lebo príde aj Android a všetko má byť v jednom jazyku, TypeScripte **[zadanie]**. Lokálny režim tomu pomáha: React Native má hotové moduly na TCP/TLS sockety a SQLite, takže jadro pošty potrebuje len tenkú natívnu spojku bez logiky.

## Overenie realizovateľnosti (hotové)

Test z 3. 12. 2026 (worktree vetva `worktree-agent-a56abc195214ce7d7`, priečinok `spikes/rn-mail-spike`) overil na simulátore iPhone 18 Pro, Debug aj Release, 17 z 17 kontrol:

- `imapflow`, `nodemailer` a `mailparser` bežia na Hermes cez `react-native-tcp-socket` s vrstvou, ktorá napodobňuje moduly Node.
- Skutočné `@relay/engine`, `@relay/mail-core` a `@relay/store-sqlite` stiahli 500 mailov z GreenMail do SQLite v telefóne: prvý sync 5,2 s, ďalší 0,9 s, stránka schránky a FTS5 hľadanie 1 ms. Všetkých 41 migrácií prebehlo za 64 ms.
- IDLE, SMTP na 465, windows-1250 a TLS spojenie na skutočný Gmail fungujú.
- Použité: Expo SDK 58.0.25 (development build), React Native 0.88.1 (nová architektúra, Hermes), react-native-tcp-socket 6.4.3, expo-sqlite 58.0.17, drizzle-orm 0.45.4, readable-stream 4.8.0, buffer 6.0.3, @noble/hashes 2.4.0.

Nájdené problémy, ktoré rieši tento návrh: STARTTLS na iOS zamŕza, Hermes nevie čítať IMAP dátumy, rozdiely balíka `buffer` voči Node, chýba `Intl.Segmenter` a `AsyncLocalStorage`, ovládač Drizzle pre expo-sqlite neuvoľňuje pripravené príkazy, synchronizácia blokuje JS vlákno až 0,6 s a Android verzia socket modulu nekontroluje meno servera v certifikáte.

Druhý test z 3. 12. 2026 (vetva `spike/off-ui-thread`, priečinok `spikes/rn-offthread-spike`) overil na tom istom simulátore v Release builde, či jadro pošty môže bežať mimo hlavného JS vlákna. Skutočné `createLocalCore` z `@relay/local-runtime` synchronizovalo 500 správ z GreenMail, výsledky sú medián 3 behov:

- Jadro vo worker runtime: synchronizácia 5618 ms, najdlhší blok hlavného JS vlákna 47 ms, 0 medzier nad 50 ms, najviac 370 MB pamäte (max RSS).
- Jadro na hlavnom JS vlákne: synchronizácia 5633 ms, najdlhší blok 500 ms, 14 medzier nad 50 ms, najviac 478 MB.
- Delenie času na hlavnom vlákne (`Scheduler.yield()` po každej správe) nepomohlo. Celkový čas blokovania klesol, ale bloky okolo 500 ms zostali, lebo `imapflow` spracuje celú dávku odpovede naraz.
- Prenos dát socketov medzi vláknami je lacný: 692 KB za 9 ms na hlavnom JS vlákne.

Druhý test našiel ďalšie problémy: z worker runtime nie sú dostupné natívne moduly (ani expo-sqlite, ani socket modul), nezachytená výnimka vo workeri ukončí Release aplikáciu, workeru chýbajú webové globály (`URL`, `EventTarget`, `structuredClone`, `crypto.getRandomValues`), `whatwg-url` pod Hermes padá už pri načítaní a op-sqlite ukončí aplikáciu, keď GC uvoľní zatvorenú databázu vo workeri.

## Ciele

- Aplikácia pre iPhone, ktorá zobrazí a spracuje skutočnú poštu z IMAP/SMTP účtov a Gmailu bez servera Relay **[zadanie]**.
- Rozsah obrazoviek a správania ako v prvej verzii (Pošta, gestá a Späť, vlákno, odpoveď a nový mail, Úlohy, Hľadať), plus pridanie a odobratie účtu **[zadanie]**.
- Úlohy sa v telefóne pridávajú ručne z vlákna, lebo AI ani synchronizácia s Macom v prvej verzii nie sú **[zadanie]**.
- Vlákno zobrazí prijaté prílohy, dajú sa otvoriť, a HTML mail zobrazí vložené obrázky (`cid:`) **[zadanie]**.
- Hľadať prehľadáva aj staršiu poštu priamo na poštovom serveri používateľa, ako desktop **[zadanie]**.
- Jadro pošty a pravidlá sú spoločné s desktopom. Kód sa nekopíruje.
- Kód je pripravený na Android. Android build a vydanie prídu neskôr **[zadanie]**.
- Plynulé ovládanie: gestá a posúvanie sa nesekajú ani počas synchronizácie.
- Správanie desktopu sa nezmení.

## Mimo rozsahu

- AI v akejkoľvek podobe a kalendár **[zadanie]**.
- Notifikácie a push relay. Sú samostatný projekt 3 **[zadanie]**.
- Synchronizácia s Macom a režim so serverom na mobile.
- Android vydanie, iPad, otáčanie na šírku, App Store a TestFlight **[návrh]**.
- Nastavenia okrem účtov, automatizácie, úprava splitov, štítky, presun do priečinka, posielanie príloh, kópia a skrytá kópia, koncepty, plánované odoslanie, preposielanie a úprava alebo mazanie úloh, rovnako ako v prvej verzii **[návrh]**.
- Prevádzka servera codevo akéhokoľvek druhu.

## Čomu sa vyhnúť

- Server codevo, ktorý vidí poštu, heslá alebo tokeny používateľov.
- Druhá kópia pravidiel pošty, synchronizácie alebo databázy pre mobil.
- Vypnutá kontrola certifikátov. Testovacie certifikáty (GreenMail, STARTTLS server) pozná len samostatný variant aplikácie `e2e`, nikdy produkčná konfigurácia (pozri Overenie).
- Zásahy do `@relay/engine` kvôli mobilu, ak problém patrí adaptéru alebo platforme. Povolené sú dve zmeny, ktoré sú nové prípady použitia, nie úpravy pre jednu platformu: ručné vytvorenie úlohy z vlákna a port na uvoľnenie vlákna počas synchronizácie (desktop ho dostane s prázdnou implementáciou).
- Natívny kód s logikou. Malé natívne moduly (Swift alebo Objective-C++, neskôr Kotlin alebo C++) sú povolené len ako tenké spojky tam, kde JS knižnica neexistuje **[zadanie]**.

## Prístupy

### Technológia mobilu

1. **React Native s Expo (vybrané, [zadanie])**: jeden jazyk pre iOS aj Android a vyspelé moduly na sockety a SQLite. Rozhranie sa píše nanovo.
2. Capacitor so Swift a Kotlin doplnkami: zachová súčasné obrazovky, ale lokálny režim by potreboval dva natívne jazyky navyše.
3. Natívna aplikácia vo Swifte: najlepší výkon, ale druhá kópia jadra pošty a samostatná Android aplikácia.

### Kde beží jadro pošty

1. **TypeScript jadro nad vrstvou, ktorá napodobňuje Node (vybrané, [návrh])**: spike ukázal, že `engine`, `mail-core` aj `store-sqlite` fungujú takmer bez zmeny.
2. Pribalený Node runtime (nodejs-mobile): najviac zhody s desktopom, ale runtime je Node 18 bez bezpečnostných opráv.
3. Natívne jadro: rýchle, ale v ďalšom jazyku a s kopírovanými pravidlami.

### Databáza v telefóne

1. **op-sqlite 19.0.5 za portom `ExpoSqliteLike` (vybrané, [návrh])**: natívna knižnica op-sqlite sa dá nainštalovať do worker runtime, expo-sqlite nie. `store-sqlite` si ponechá port `ExpoSqliteLike` a synchrónny Drizzle ovládač, takže synchrónny prístup repozitárov (asi 260 volaní) sa nemení. Adaptér nad op-sqlite nedrží pripravené príkazy, každé volanie spustí príkaz znova, preto netreba opravu Drizzle ovládača. Pri otvorení nastaví pragmy `journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout = 5000` a `foreign_keys = ON`.
2. expo-sqlite so synchrónnym Drizzle ovládačom: pôvodná voľba. Z worker runtime nie je dostupné a jeho Drizzle ovládač neuvoľňuje pripravené príkazy. Jadro expo-sqlite nepoužíva.
3. op-sqlite s asynchrónnym Drizzle ovládačom: hotový ovládač, ale všetky volania repozitárov by sa museli prepísať na asynchrónne.

### Ako mobil zloží lokálny režim

1. **Nový balík `@relay/local-runtime` (vybrané, [návrh])**: platformovo nezávislé zloženie lokálneho režimu, dnes v `apps/desktop/src/main`, sa presunie do balíka, ktorý použije desktop aj mobil. Rovnaký postup ako pri presune do `@relay/client`.
2. Mobil si zloží engine sám: menej zmien na desktope, ale asi 1 000 riadkov zapojenia by sa skopírovalo a časom rozišlo.

## Architektúra

```
apps/mobile-native (Expo, React Native)
  UI runtime: gestá a animácie (Reanimated, Gesture Handler)
  RN runtime (hlavné JS vlákno): obrazovky, TanStack Query z @relay/client
      LocalMailClient (@relay/client/local) nad TransportRelayBridge (@relay/mobile-core)
      PlatformHost: Keychain, súbory, stav aplikácie, otváranie odkazov
      hostiteľ socketov (@relay/react-native-node) nad react-native-tcp-socket
      |  IPC obálky, volania platformy a sockety cez Channel
      |  (worker: scheduleOnRuntime / scheduleOnRN, alebo v procese)
      v
  worker runtime relay-core (react-native-worklets, Bundle Mode)
      CoreHost (@relay/mobile-core) so smerovačmi IPC z @relay/local-runtime
      = @relay/engine + @relay/store-sqlite (op-sqlite) + @relay/mail-core
      nad @relay/react-native-node (net, tls, stream, buffer ..., sockety cez relé)
      natívna spojka modules/relay-worker-glue: op-sqlite, logovanie, náhoda

apps/desktop (Electron main) --> @relay/local-runtime (better-sqlite3, Node)
```

### Balíky

- **`@relay/local-runtime` (nový)**: zloženie lokálneho režimu presunuté z `apps/desktop/src/main/composition` a súvisiacich priečinkov: zapojenie engine a adaptérov pošty, plánovač synchronizácie a sledovania účtov, odložené úlohy (pripomienky, odložené odoslanie), udalosti pre klienta, ukladanie tajomstiev do menných priestorov a pripojenie Google účtu. Platformu dostane cez porty: úložisko tajomstiev, súbory príloh, časovače, stav aplikácie (popredie, pozadie, spánok), otvorenie OAuth prihlásenia, databázu a zdroj Google klienta. Desktop ho použije bez zmeny správania. AI, MCP, task systémy a kalendár môžu zostať v desktope alebo byť voliteľné časti balíka **[builder]**, mobil ich nezapína. Z `apps/desktop/src/main` sa sem presunú aj IPC smerovače (`IpcInvokeRouter`, `IpcStreamRouter`) a lokálne handlery, aby nimi mobil obsluhoval tie isté požiadavky ako desktop. Balík je platformovo nezávislý: bez `node:*`, React Native a Expo.
- **`@relay/mobile-core` (nový)**: platformovo nezávislé spojenie UI a jadra. Obsahuje protokol správ medzi runtime (zod schémy), `Channel` (rozhranie kanála), `CoreHost` (otvorí SQLite, spustí migrácie, zloží `createLocalCore` a obsluhuje požiadavky smerovačmi z `@relay/local-runtime`), `TransportRelayBridge` (`RelayBridge`, ktorý posiela desktopové IPC obálky cez kanál) a `PlatformHost` (na RN runtime odpovedá na volania platformy z workera). Nepozná worklets ani natívne moduly, tie dodá aplikácia.
- **`@relay/react-native-node` (nový)**: náhrady modulov Node pre React Native zo spikov (`net` a `tls`, `stream`, `buffer` s opravou `subarray` a base64url, `process.nextTick` cez mikroúlohy, `crypto` nad `@noble/hashes` a natívnym zdrojom náhody, `events`, `util`, `url` a prázdne náhrady), webové globály pre worker runtime (`URL`, `EventTarget`, `structuredClone`, `crypto.getRandomValues`) a relé socketov: worker posiela príkazy socketu cez kanál a hostiteľ socketov na RN runtime ich vykoná nad `react-native-tcp-socket`. STARTTLS rieši tento hostiteľ socketov, nie oprava `react-native-tcp-socket`. Metro konfigurácia namapuje moduly Node na náhrady. Importuje ho len mobilná aplikácia.
- **`@relay/store-sqlite`**: dostane voľbu ovládača (better-sqlite3 na desktope, op-sqlite na mobile cez port `ExpoSqliteLike`) s rovnakými repozitármi a migráciami. `TransactionContext` prestane závisieť od `AsyncLocalStorage`. Nové riešenie musí byť správne aj pri súbežných operáciách a overí sa testami na oboch platformách **[builder: tvar riešenia]**.
- **`@relay/mail-core`**: malé úpravy prenositeľnosti: náhrada za `Intl.Segmenter`, náhrada `domainToASCII` z `node:url` a možnosť dodať vlastné otvorenie TCP spojenia pre SMTP. `whatwg-url` sa nahradí knižnicou `punycode`, ktorá prevedie každú časť domény zvlášť, lebo `whatwg-url` pod Hermes padá už pri načítaní. `smtp-transport` importuje `node:net` už pri načítaní. Metro alias ho na mobile mapuje na náhradu socketov, kód sa nemení. Desktop sa správa rovnako.
- **Opravy knižníc tretích strán** cez `pnpm patch`: čítanie dátumov v `imapflow` a `mailparser` (namiesto globálnej úpravy `Date`). STARTTLS rieši hostiteľ socketov v `@relay/react-native-node` a adaptér nad op-sqlite nedrží pripravené príkazy, takže opravy `react-native-tcp-socket` ani Drizzle ovládača netreba. Ak je oprava vhodná pre autorov knižnice, pošle sa im aj návrh opravy **[návrh]**.
- **`@relay/client`**: mobil používa rozhrania, TanStack Query hooky a pravidlá ako doteraz. Desktopový `LocalMailClient` sa presunie do `@relay/client/local` a mobil ho použije nad `TransportRelayBridge`. Predvoľby serverov pošty (`guessSettings`, dnes v `apps/desktop/src/renderer/src/lib/provider-presets`) a pravidlá formulára účtu sa presunú sem, aby ich mobil nekopíroval.
- **`@relay/ui`** je postavené na DOM, mobil ho nepoužije. Farby, písmo a rozmery z neho môže mobil prevziať, ak sú v obyčajnom TypeScripte, inak sa vyčlenia do formy použiteľnej v oboch **[builder]**.

### Aplikácia

- Nová aplikácia vzniká v `apps/mobile-native` (balík `@relay/mobile-native`) **[návrh]**. Capacitor aplikácia `apps/mobile` zostane ako vzor správania, kým ju nová nenahradí. Odstráni sa v poslednom PR. Nebola vydaná, nikto o ňu nepríde.
- Expo development build s CNG (Continuous Native Generation): natívne priečinky generuje prebuild. Natívne nastavenia patria do Expo konfigurácie a config pluginov, natívna spojka je lokálny Expo modul v `modules/`. Priečinky `ios` a `android` sa necommitujú **[návrh]**.
- Iba composition root aplikácie vytvára runtime, klientov a natívne závislosti. Obrazovky volajú `MailClient` a malé rozhrania platformy (otvorenie odkazu, stav aplikácie), nie natívne moduly priamo.
- Mobil používa ten istý `LocalMailClient` z `@relay/client/local` ako desktop, len nad `TransportRelayBridge` namiesto Electron IPC. Mapuje chyby na chyby z `@relay/client` a posiela udalosti, z ktorých TanStack Query obnovuje cache.
- Testy obrazoviek používajú Jest (jest-expo) a React Native Testing Library, len v tejto aplikácii. Balíky zostávajú na Vitest.

### Jadro mimo UI vlákna

Spike ukázal, že synchronizácia na hlavnom JS vlákne blokuje rozhranie až 0,6 s. Gestá a animácie preto bežia cez Reanimated a Gesture Handler na UI vlákne a jadro beží v samostatnom JS runtime **[návrh]**.

Overené druhým testom (pozri Overenie realizovateľnosti). Jadro beží vo worker runtime z react-native-worklets 0.13.1 v Bundle Mode. Ten vyhodnotí celý balík aplikácie, takže worker importuje skutočné `engine`, `mail-core`, `store-sqlite` a `local-runtime`. Natívne moduly z workera dostupné nie sú, preto natívna spojka ako lokálny Expo modul (`modules/relay-worker-glue`) nainštaluje do worker runtime op-sqlite, natívne logovanie a kryptograficky bezpečný zdroj náhody **[zadanie: malé natívne moduly povolené]**. Sockety a platformové služby (Keychain, súbory, stav aplikácie, otváranie odkazov) zostávajú na RN runtime a worker ich volá cez ten istý kanál ako požiadavky z UI.

Sú dva transporty: worker (predvolený) a v procese, keď jadro beží na RN runtime (hlavnom JS vlákne), napríklad na ladenie. Prepína ich jedno nastavenie v kompozícii aplikácie, obrazovky ani `LocalMailClient` o transporte nevedia.

Z workera nesmie vyhodiť výnimku nič, lebo nezachytená výnimka vo workeri ukončí Release aplikáciu. Každý vstupný bod workera validuje správu cez zod a každú chybu pošle späť ako obálku (neúspešný výsledok požiadavky, chybová správa streamu, zlyhaný štart jadra alebo záznam logu).

Delenie synchronizácie na hlavnom vlákne cez port `Scheduler` v engine sa ako náhradné riešenie neosvedčilo (bloky okolo 500 ms zostali). Port zostáva, desktop má prázdnu implementáciu.

### Android dvojča

Android sa v tomto projekte neimplementuje, ale natívna spojka a sockety budú mať na Androide dvojča **[zadanie: Android neskôr]**:

- JNI/C++ modul, ktorý zavolá `opsqlite::install` na worker runtime, rovnako ako iOS spojka.
- CMake prepojenie s knižnicou RNWorklets, aby modul dostal worker runtime.
- Zdroj náhody cez `SecureRandom`, logovanie cez `__android_log_write`.
- `react-native-tcp-socket` na Androide nekontroluje SNI ani meno servera v certifikáte. Pred vydaním na Android treba vlastnú opravu alebo iný socket modul.
- Keystore namiesto Keychainu cez expo-secure-store funguje bez zmeny.

### Účty a prihlásenie

- **IMAP/SMTP**: e-mail, heslo, meno odosielateľa a servery. Servery sa predvyplnia podľa domény rovnako ako na desktope a dajú sa zmeniť. Pred uložením sa overí prihlásenie na IMAP aj SMTP. Chyba povie, čo zlyhalo (server, prihlásenie, certifikát).
- **Gmail**: systémové okno prihlásenia (`ASWebAuthenticationSession` cez expo-auth-session) s PKCE a Google OAuth klientom typu iOS bez client secret. Token a refresh token rieši `mail-core` (XOAUTH2) ako na desktope.
- Heslá a tokeny sú v Keychaine cez expo-secure-store, nikdy v SQLite ani v súboroch.
- Odobratie účtu zmaže jeho poštu z databázy telefónu a jeho tajomstvá z Keychainu.
- Pred začiatkom Gmail časti musí vlastník vytvoriť OAuth klienta typu iOS v tom istom Google Cloud projekte ako desktop. Rozsah `https://mail.google.com/` potrebuje rovnaké overenie u Googlu ako desktop.

### Synchronizácia a práca na pozadí

- V popredí: synchronizácia pri otvorení aplikácie a pri potiahnutí zoznamu nadol, IDLE na otvorenom účte, kým je aplikácia v popredí **[návrh]**.
- Pri prechode do pozadia sa dokončí čakajúce odoslanie a spojenia sa zatvoria. Pri návrate sa synchronizuje znova. Na dokončenie odoslania si aplikácia vypýta od iOS čas navyše (`beginBackgroundTask`) cez malý natívny modul, ak na to nie je hotová knižnica. iOS čas navyše nemusí dať alebo ho môže skrátiť. Prerušené odoslanie preto zostane uložené ako čakajúce s neistým výsledkom a používateľ ho uvidí. Pred ďalším pokusom aplikácia hľadá mail podľa Message-ID v priečinku Odoslané. Nájdený mail znamená, že odišiel. Ak ho nenájde, výsledok zostáva neistý (server mohol mail prijať a kópiu do Odoslaných neuložiť), takže aplikácia pred opakovaním používateľa upozorní, že mail mohol odísť **[builder: presný spôsob overenia]**.
- Občasná synchronizácia na pozadí cez `BGAppRefreshTask` (expo-background-task), ak ju systém povolí. Bez notifikácií **[návrh]**.
- Pošta sa sťahuje s rovnakými pravidlami ako na desktope. Predvolené okno offline pošty a limity na telefóne zvolí builder s ohľadom na miesto v telefóne **[builder]**.

### Obrazovky

Platí správanie z `2026-11-30-mobile-app-design.md`, kapitola "Obrazovky a správanie", s týmito rozdielmi **[návrh]**:

- Zmizne označenie "Ukážkové dáta" a texty o ukážke. Odoslanie skutočne odošle mail.
- Pribudne prvé spustenie bez účtu (ponuka Pridať účet: Gmail alebo iný e-mail) a obrazovka Účty (zoznam, pridanie, odobratie), dostupná z výberu účtu.
- Dáta zostávajú po zatvorení aplikácie, sú v databáze telefónu.
- Zoznam ukazuje stav synchronizácie a chybu účtu (napríklad zlé heslo) s možnosťou opraviť ho.
- Splity: skutočný účet nemá predvolené splity ani na desktope (tie sú len v ukážkových dátach). Bez splitov sa záložky v Doručenej pošte nezobrazia. Úprava splitov nie je v rozsahu, takže v prvej verzii záložky v praxi neuvidíme, ale zobrazenie zostáva pripravené **[návrh]**.
- Úlohy: vo vlákne pribudne akcia **Pridať úlohu** s voliteľným názvom (predvolene predmet) a prioritou. Engine dostane nový prípad použitia na ručnú úlohu so zdrojom `manual`, ktorý už doménový model pozná. Záložka Úlohy, zaškrtnutie a Späť fungujú podľa prvej verzie. Úprava a mazanie úloh nie sú v rozsahu **[návrh]**.
- Prílohy: pod správou je zoznam príloh s názvom a veľkosťou. Ťuknutie stiahne prílohu (ak ešte nie je v telefóne) a otvorí ju v systémovom náhľade alebo ponuke Zdieľať. Vložené obrázky (`cid:`) sa zobrazia v HTML maile z telefónu, nie sú to obrázky z internetu. Súbory príloh sú za portom úložiska v `@relay/local-runtime` **[návrh]**.
- Hľadať: najprv výsledky z databázy telefónu, potom staršie výsledky z poštového servera cez `ServerSearchService` ako na desktope, s vlastným stavom načítania a chyby **[návrh]**.
- HTML mail sa zobrazuje v `react-native-webview` s rovnakou ochranou ako doteraz: bez skriptov, s CSP, obrázky z internetu blokované do súhlasu, odkazy v systémovom prehliadači. Platia testy so škodlivými mailmi z prvej verzie.
- Sieťové požiadavky robí aplikácia len na poštové servery používateľa, Google prihlásenie a obrázky v maile po súhlase.

Navigácia, vzhľad prvkov a animácie sú na builderovi, v štýle makety `design/prototype/mobile.html` a tmavej témy Relay. Vlastník ich uvidí na snímkach v PR.

## Obmedzenia

- Platia pravidlá z `CLAUDE.md` a `docs/ARCHITECTURE.md`: TypeScript strict, SOLID, malé súbory, žiadne `any`, `else` ani komentáre, vstupy validované cez zod, slovenské texty s diakritikou a len obyčajný spojovník.
- Balíky neimportujú z aplikácií. Pravidlo v `packages/config/eslint/boundaries.js` sa rozšíri o nové balíky a aplikáciu.
- Verzie knižníc presne, staré aspoň dva týždne.
- Vývojový Mac: Xcode 27.2, simulátory iPhonu, CocoaPods. Java a Android SDK nie sú, Android sa overí, keď budú nainštalované.
- Testy: logika v balíkoch používa Vitest a skutočné súčasti ako doteraz. Na obrazovky React Native Vitest nestačí, preto `apps/mobile-native` používa Jest (jest-expo) s React Native Testing Library. Je to jediná výnimka z pravidla "Vitest všade" **[návrh]**. Moje služby ani repozitáre sa nemockujú. Natívne moduly v Jest testoch nahradí pamäťová implementácia rozhraní platformy.

## Overenie

- `pnpm lint`, `pnpm typecheck` a `pnpm test` pre celý projekt. CI spúšťa kontroly aj pre nové balíky a aplikáciu, bez iOS buildu.
- Desktop prejde všetkými existujúcimi testami po presune do `@relay/local-runtime` a `store-sqlite` zmenách bez úpravy ich očakávaní.
- Testy `store-sqlite` bežia proti better-sqlite3 aj proti op-sqlite rozhraniu (v Node cez SQLite s rovnakým synchrónnym rozhraním) **[builder: presný spôsob]**.
- End-to-end na simulátore iPhonu cez Maestro proti GreenMail (IMAPS a SMTPS), v oboch režimoch jadra (worker aj v procese): pridanie účtu, prvý sync, otvorenie vlákna, Hotovo, pripomienka, Späť, odpoveď s archivovaním, nový mail, Úlohy, Hľadať, odobratie účtu, reštart aplikácie s dátami. Každý PR pokryje svoju časť.
- Testovacie certifikáty (GreenMail, STARTTLS server) pozná iba samostatný variant aplikácie `e2e` s iným bundle id. Platia len pre loopback adresy a sú pripnuté podľa portu. Produkčná konfigurácia ich nemá a test to overuje.
- GreenMail 2.1.15 STARTTLS neponúka, preto STARTTLS overuje malý lokálny testovací server.
- Kontrola reloadu: opakovaný štart jadra a reload aplikácie nesmú ukončiť aplikáciu (op-sqlite pri uvoľnení databázy cez GC).
- Výkon v Release builde na simulátore: prvý sync 500 mailov, najdlhší blok hlavného JS vlákna, posúvanie a gestá počas synchronizácie bez viditeľného zaseknutia. Výsledky v PR.
- Skutočný IMAP účet a Gmail overí vlastník na vlastnom iPhone.

## Poradie práce

Veľký projekt v štyroch krokoch, druhý je rozdelený na dva PR **[návrh]**:

1. **Spoločný lokálny runtime**: `@relay/local-runtime` presunutý z desktopu, voľba ovládača a nové `TransactionContext` v `store-sqlite`, úpravy prenositeľnosti v `mail-core`, port na uvoľnenie vlákna a ručná úloha v engine. Desktop bez zmeny správania. Ďalší PR začne, až keď desktop prejde všetkými kontrolami.
2. **Základ React Native aplikácie a skutočná pošta**:
   - **2a, základ**: `apps/mobile-native`, `@relay/mobile-core`, `@relay/react-native-node`, opravy knižníc, op-sqlite, jadro vo worker runtime s natívnou spojkou, presun IPC smerovačov a `LocalMailClient` do balíkov, pridanie IMAP/SMTP účtu a jednoduchá Doručená pošta. Overený na simulátore cez Maestro.
   - **2b, zoznam a vlákno**: plný zoznam (stav synchronizácie, chyba účtu, výber priečinka a účtu, stránkovanie) a vlákno so skutočnými dátami vrátane príloh a vložených obrázkov (`cid:`).
3. **Akcie a zvyšok rozsahu**: gestá, Späť, odpoveď a nový mail, Úlohy s ručným pridaním, Hľadať vrátane servera pošty, obrazovka Účty a prístupnosť.
4. **Gmail a dokončenie**: Gmail prihlásenie, synchronizácia na pozadí, odstránenie `apps/mobile`, aktualizácia `docs/ARCHITECTURE.md`.

## Riziká

- **Bundle Mode** v react-native-worklets je podľa knižnice experimentálny a jeho rozhranie sa medzi verziami mení. Verzia je pripnutá presne a pri aktualizácii treba počítať s opravami. Delenie času na hlavnom vlákne ako náhrada nestačí.
- **Výnimky vo workeri** ukončia Release aplikáciu. Pomáhajú chybové obálky na každom vstupnom bode a natívne logovanie.
- **op-sqlite pri GC** ukončí aplikáciu, keď Hermes uvoľní zatvorenú databázu vo workeri. Jadro drží jedno dlhodobé spojenie a reload aplikácie overuje samostatná kontrola.
- **Android**: `react-native-tcp-socket` na Androide nekontroluje meno servera v certifikáte ani neposiela SNI. Pred vydaním pre Android treba opravu alebo iný socket modul, pozri Android dvojča. Do tej doby sa Android nevydáva.
- **iOS TLS**: modul používa staršie Apple rozhranie s TLS 1.2 a dáta prechádzajú do JS ako base64 text. Pre prvú verziu stačí. Rýchlejší JSI modul je možný neskôr.
- **Rozdiely Hermes a Node**: niektoré chyby sú tiché (napríklad dátumy, kvôli ktorým sa neimportoval žiadny mail). End-to-end testy na simulátore preto overujú aj obsah, nie len to, že nič nespadlo.
- **Gmail overenie u Googlu** platí rovnako ako pre desktop.

## TODO po prvej verzii

1. Notifikácie: push relay bez prístupu k pošte (Gmail `watch`, Pub/Sub, APNs) a rozšírenie, ktoré v telefóne stiahne odosielateľa a predmet. Vyžaduje platený Apple Developer účet. Vlastný návrh.
2. Android: Android SDK na vývojovom Macu, oprava socket modulu, build a overenie.
3. AI na mobile, ak bude dostupné bez servera codevo.
4. Rozšírenia: kalendár, prílohy, koncepty, kópia a skrytá kópia, úprava splitov, App Store.

## Na builderovi

- Presné rozdelenie súborov a exportov v `@relay/local-runtime` a `@relay/react-native-node`, ak platia uvedené závislosti a desktop sa nezmení.
- Tvar nového `TransactionContext`.
- Navigácia, vzhľad, animácie a texty.
- Spôsob testovania `store-sqlite` s oboma ovládačmi.
- Predvolené limity offline pošty v telefóne.
