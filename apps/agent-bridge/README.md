# Agent bridge

Malá služba, ktorá z Discord správy spustí vlákno v T3 Code. Klikneš pravým na správu, vyberieš projekt, stroj, agenta a akciu, a dostaneš odkaz na bežiace vlákno. Výber vidíš iba ty. Služba nikdy nič nenapíše do kanála a odpoveď posielaš sám.

Beží na stroji, kde beží T3 Code. Potrebuje Node 22 alebo novší a `pnpm install` v koreni repozitára.

Všetky príkazy nižšie spúšťaj z priečinka `apps/agent-bridge`.

Rovnakú službu vie spustiť aj Relay v časti **Nastavenia** > **Spúšťanie z Discordu**, bez terminálu a súboru `env`. Beží však iba vtedy, keď beží Relay. Tento návod potrebuješ, len ak má služba bežať aj bez neho.

## 1. Discord aplikácia

Vytvor novú aplikáciu iba pre túto službu. Registrácia príkazov nahradí **všetky** príkazy aplikácie, takže v aplikácii, ktorú už používaš na niečo iné, by jej príkazy zmizli.

1. Na <https://discord.com/developers/applications> klikni na **New Application** a zadaj názov.
2. **General Information**: **Interactions Endpoint URL** nechaj prázdne.
3. **Installation**: zapni **User Install**, vypni **Guild Install**, **Install Link** nastav na **None** a ulož.
4. **Bot**: vypni **Public Bot**. Všetky **Privileged Gateway Intents** nechaj vypnuté.
5. **Bot** > **Reset Token**: token vlož rovno do setupu v kroku 2. Nikam inam ho neposielaj. Discord ho ukáže iba raz.

Application ID ani svoje ID používateľa hľadať nemusíš, setup si ich zistí sám.

## 2. Nastavenie

```sh
bin/agent-bridge setup
```

Setup sa opýta iba na to, čo sa nedá zistiť:

1. Vypýta si token bota. Pri písaní sa nezobrazí.
2. Z Discordu načíta aplikáciu a jej vlastníka a nechá ťa ho potvrdiť. Na ID používateľa sa pýta iba vtedy, keď aplikácia patrí tímu alebo Discord vlastníka neuvedie.
3. Skontroluje nastavenie aplikácie z kroku 1 a pri každej chybe napíše presné miesto v Developer Portáli. Sám nič nemení.
4. Uloží nastavenie do `~/.config/agent-bridge`. Súbory môžeš čítať iba ty.
5. Ponúkne ďalšie kroky: registráciu príkazov, odkaz na pridanie aplikácie, prihlásenie do T3 Code a kontrolu. Každý sa dá preskočiť.

Setup môžeš spustiť znova. Existujúce nastavenie prepíše až po potvrdení a hodnoty, ktoré nemeníš, nechá tak. Bežiacu službu po zmene reštartuj. Keď setup zrušíš cez Ctrl+C pred uložením, nezmení sa nič.

Nový token uloží setup do nového súboru `discord-token-<id>` a až potom naň prepne `env`. Starý súbor zmaže iba vtedy, keď ho sám vytvoril pod takým menom. Súbor `discord-token` alebo iný vlastný súbor nechá tak, po zmene tokenu ho môžeš zmazať.

Databázu a prihlásenie do T3 Code ukladá služba do `~/.local/share/agent-bridge` (na Linuxe aj na macOS, prednosť má `XDG_DATA_HOME`). Iný priečinok nastavíš premennou `AGENT_BRIDGE_DATA_DIR` v súbore `env`.

**Bez terminálu.** Token si setup prečíta zo súboru, ktorý patrí tebe a má práva `600`. Token nikdy nepíš priamo do príkazu:

```sh
bin/agent-bridge setup --token-file /cela/cesta/k/tokenu --yes
```

`--yes` potvrdí nájdeného vlastníka aj zmenu existujúceho nastavenia a ďalšie kroky preskočí. Bez neho setup číta odpovede po riadkoch zo vstupu.

Ak máš v prostredí nastavené `DISCORD_*` alebo `AGENT_BRIDGE_DATA_DIR`, setup sa zastaví: prepísali by to, čo uloží.

### Ručné nastavenie

Namiesto setupu môžeš súbory pripraviť sám:

```sh
mkdir -p -m 700 ~/.config/agent-bridge
install -m 600 deploy/env.example ~/.config/agent-bridge/env
install -m 600 /dev/null ~/.config/agent-bridge/discord-token
```

Príkazy `install` spusti iba pri prvej inštalácii, existujúce súbory prepíšu. Súbor `discord-token` obsahuje iba token bota a musí mať práva `600`. V súbore `env` doplň hodnoty (cesty píš celé, `~` tu nefunguje):

| Premenná                  | Význam                                                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DISCORD_APPLICATION_ID`  | **Application ID** z **General Information**                                                                                                                           |
| `DISCORD_OWNER_ID`        | tvoje ID používateľa, nikto iný službu nepoužije. V Discorde zapni **Developer Mode** (User Settings > Advanced), klikni pravým na svoj profil a zvoľ **Copy User ID** |
| `DISCORD_BOT_TOKEN_FILE`  | cesta k súboru `discord-token`                                                                                                                                         |
| `AGENT_BRIDGE_DATA_DIR`   | priečinok pre databázu a prihlásenie do T3 Code                                                                                                                        |
| `T3_MCP_URL`              | adresa T3 Code, predvolene lokálny stroj                                                                                                                               |
| `AGENT_BRIDGE_STYLE_FILE` | nepovinné: textový súbor s pokynom, ako má znieť návrh odpovede                                                                                                        |

Namiesto `DISCORD_BOT_TOKEN_FILE` sa dá použiť `DISCORD_BOT_TOKEN`, súbor je však bezpečnejší. Nastav práve jednu z nich. Iné umiestnenie súboru `env` nastavíš premennou `AGENT_BRIDGE_ENV_FILE` (celá cesta).

Súbor `env` musí byť obyčajný súbor (nie symbolický odkaz), patriť tebe a mať práva `600`. Inak sa služba nespustí a napíše dôvod. Načítajú sa z neho iba premenné z tabuľky a `DISCORD_BOT_TOKEN`, ostatné (napríklad `NODE_OPTIONS`) sa ignorujú. Hodnota nastavená priamo v prostredí má prednosť.

Priečinok `AGENT_BRIDGE_DATA_DIR` musí patriť tebe a nesmie byť prístupný iným. Ak ešte neexistuje, služba si ho vytvorí. Existujúcemu nastav práva cez `chmod 700`. Priečinok, databáza, prihlásenie ani súbor s tokenom nesmú byť symbolické odkazy. Nadradený priečinok odkazom byť môže.

## 3. Prihlásenie a kontrola

Toto spraví setup za teba. Samostatné príkazy použi, keď si niektorý krok preskočil alebo ho treba zopakovať.

Najprv vytvor párovací kód pre T3 Code:

- **V aplikácii (bežné na macOS, príkaz `t3` netreba):** **Settings** > **Sharing & access** > **Create link**. Oprávnenia nechaj na **Standard**, potvrď a skopíruj iba kód, nie celý odkaz.
- **V termináli, ak máš príkaz `t3`:** `t3 auth pairing create --scope orchestration:read --scope orchestration:operate --ttl 5m --label agent-bridge`

Potom spusti:

```sh
bin/agent-bridge register-commands
bin/agent-bridge t3-sign-in
bin/agent-bridge doctor
```

- Aplikáciu si pridáš cez odkaz, ktorý vypíše setup. Pri ručnom nastavení doň doplň Application ID:
  `https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&integration_type=1&scope=applications.commands`
  Ak to pri vypnutom **Public Bot** zlyhá, zapni ho, aplikáciu si pridaj a znova ho vypni.
- `register-commands` nahradí všetky príkazy tejto Discord aplikácie. Stačí ho spustiť raz a potom po zmene názvov príkazov. Reštartuj Discord. Príkazy nájdeš po kliknutí pravým na správu v ponuke **Apps**.
- `t3-sign-in` si vypýta párovací kód. Kód platí krátko a iba raz, pri písaní sa nezobrazí. Rozsah prístupu určuje `t3-sign-in`, nie kód.
- Predvolené prihlásenie dovolí iba kontrolu a návrh opravy. Ak chceš aj akciu **Opraviť vo vlastnej vetve**, použi `bin/agent-bridge t3-sign-in --allow-edits`.
- `doctor` overí nastavenie, databázu, token bota, prihlásenie do T3 Code a stroje a ukáže, čo treba opraviť. V Discorde ani v T3 Code nič nezmení. Ak databáza ešte neexistuje, vytvorí ju. Či sú zaregistrované príkazy, nekontroluje.

Prihlásenie do T3 Code platí 30 dní. Potom vytvor nový kód a zopakuj `t3-sign-in`. Službu netreba reštartovať. Bežiaca služba na koniec platnosti upozorňuje v logu od piateho dňa vopred, raz za deň (udalosť `t3-session`, úroveň `warn`).

Prihlásenie patrí k jednej adrese T3 Code. Po zmene `T3_MCP_URL` sa prihlás znova, token sa na inú adresu nepošle.

## 4. Spustenie

Najprv vyskúšaj `bin/agent-bridge start` v termináli, zastavíš ju cez Ctrl+C. Keď funguje, nastav ju ako službu. Doplň svoje cesty (celé, bez medzier a bez znaku `|`):

```sh
APP_DIR=$(pwd -P)
NODE_DIR=$(dirname "$(command -v node)")
ENV_FILE=$HOME/.config/agent-bridge/env
DATA_DIR=/cesta/z/AGENT_BRIDGE_DATA_DIR
render() { sed -e "s|@APP_DIR@|$APP_DIR|g" -e "s|@NODE_DIR@|$NODE_DIR|g" -e "s|@ENV_FILE@|$ENV_FILE|g" -e "s|@DATA_DIR@|$DATA_DIR|g" "$1"; }
```

`DATA_DIR` musí byť rovnaká cesta ako `AGENT_BRIDGE_DATA_DIR` v súbore `env` a priečinok už musí existovať (vytvorí ho `t3-sign-in` alebo `doctor`). Ak Node spravuje asdf alebo mise, použi `NODE_DIR=$(dirname "$(node -p process.execPath)")`.

Služba do repozitára nič nezapisuje, stačí jej právo na čítanie. Zapisuje iba do `AGENT_BRIDGE_DATA_DIR`.

Pri vypnutí počká služba na rozbehnuté spustenie vlákna najviac 85 sekúnd, preto má v súbore služby limit 90 sekúnd. Ak to nestihne, spustenie ostane v databáze ako nepotvrdené a pri ďalšom otvorení správy sa overí.

Súbor `env` a token sa čítajú iba pri štarte, po ich zmene službu reštartuj. Po zmene verzie Node, presune repozitára alebo zmene šablóny v `deploy` službu vypni, vytvor jej súbor znova a zapni ju.

**Linux (systemd)**

```sh
mkdir -p ~/.config/systemd/user
render deploy/agent-bridge.service.template > ~/.config/systemd/user/agent-bridge.service
systemctl --user daemon-reload
systemctl --user enable --now agent-bridge
loginctl enable-linger
journalctl --user -u agent-bridge -f
```

`enable-linger` nechá službu bežať aj po odhlásení. Ak služba skončí so stavom `226/NAMESPACE`, systém nepovoľuje používateľským službám menné priestory: z unit súboru odstráň `ProtectSystem`, `ProtectHome`, `ReadWritePaths` a `PrivateTmp`.

**macOS (launchd)**

Najprv ukonči `start` v termináli, naraz má bežať iba jedna služba.

```sh
mkdir -p ~/Library/LaunchAgents
render deploy/agent-bridge.plist.template > ~/Library/LaunchAgents/relay.agent-bridge.plist
plutil -lint ~/Library/LaunchAgents/relay.agent-bridge.plist
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/relay.agent-bridge.plist
tail -f "$DATA_DIR/agent-bridge.log"
```

V logu sa má objaviť `gateway-ready`. Služba beží, kým si prihlásený, a spustí sa po každom prihlásení do macOS.

- Reštart: `launchctl kickstart -k "gui/$(id -u)/relay.agent-bridge"`
- Vypnutie do ďalšieho prihlásenia: `launchctl bootout "gui/$(id -u)/relay.agent-bridge"`

## Iba jedna služba naraz

Nad rovnakými dátami beží vždy iba jedna služba, či už z terminálu alebo z Relay. Druhá skončí s hláškou „Služba už beží“. Zámok je v súbore `agent-bridge.lock` a uvoľní sa aj po páde, súbor preto netreba mazať.

Relay ponúkne prevzatie tohto nastavenia. Skopíruje si ho aj s históriou a pôvodné súbory nemení. Pred prevzatím službu vypni a potom ju už nezapínaj, inak sa bude s Relay biť o zámok. Cestu k súboru `env`, ktorú si zmenil cez `AGENT_BRIDGE_ENV_FILE` iba v súbore služby, Relay nenájde.

## Odinštalovanie

1. Vypni službu a zmaž jej súbor.

   macOS:

   ```sh
   launchctl bootout "gui/$(id -u)/relay.agent-bridge"
   rm ~/Library/LaunchAgents/relay.agent-bridge.plist
   ```

   Linux:

   ```sh
   systemctl --user disable --now agent-bridge
   rm ~/.config/systemd/user/agent-bridge.service
   systemctl --user daemon-reload
   ```

2. V T3 Code v **Settings** > **Sharing & access** zruš prístup klientovi **Relay agent bridge**.
3. Na <https://discord.com/developers/applications> zmaž aplikáciu z časti 1. Tým prestane platiť aj token bota.
4. Zmaž priečinok `~/.config/agent-bridge` a priečinok `AGENT_BRIDGE_DATA_DIR`. Prídeš o zapamätané voľby, históriu spustení a kópie správ.

## Denný limit spojení

Discord povolí botovi obmedzený počet nových spojení za deň (zvyčajne 1000) a po prekročení zruší jeho token. Služba si ich preto počíta aj cez reštarty a poslednú desatinu nechá ako rezervu. Keď sa k nej dostane, s novým spojením počká. V logu je vtedy udalosť `gateway-identify-wait` s časom `until` a rovnaký čas ukáže aj `doctor`. Obnovenie prerušeného spojenia sa do limitu nepočíta.

Ak sa tento počet nedá prečítať alebo uložiť, služba sa do Discordu neprihlási a databázu skúša znova, najneskôr každú minútu. V logu je vtedy udalosť `persistence-failed` s krokom `identify-count`. `doctor` počet iba číta: keď sa to nepodarí, ukáže `[POZOR]` pri Discorde. Či sa dá počet uložiť, neoveruje, to zistíš iba z logu.

## Používanie

1. Voliteľne pri viacerých správach zvoľ **Pridať do výberu**.
2. Pri poslednej správe zvoľ **Skontrolovať v kóde**.
3. Skontroluj projekt, priečinok, stroj, agenta, model a akciu a klikni na **Spustiť**.

**Zrušiť** zahodí výber aj pozbierané správy. Ak z tej istej správy už vlákno vzniklo alebo mohlo vzniknúť, okno na to upozorní. Po odoslaní do T3 Code sa už zrušiť nedá.

### Projekt a priečinok

- **Priečinok** sa ukáže pri projekte, v ktorom T3 Code sleduje priečinky. Vyber celý projekt alebo jeden priečinok. Oprava v projekte s viacerými repozitármi potrebuje konkrétny priečinok.
- **Bez projektu** je posledná možnosť v zozname. Služba ju predvyberie, iba ak si ju naposledy použil.
- **Pridať projekt…** pridá do T3 Code priečinok, ktorý v zozname chýba. Na stroji, kde beží služba aj T3 Code, ho nájdeš prechádzaním domovského priečinka, na prepojenom stroji zadáš cestu. Na stroji so službou sa dá pridať iba viditeľný priečinok v domovskom priečinku, aj keď cestu napíšeš. Pridanie vždy potvrdíš a žiadne vlákno sa tým nespustí.
- T3 Code dovolí pridať projekt iba prihláseniu s plným prístupom (full-access). `t3-sign-in` ho nežiada, ani s `--allow-edits`, preto služba zatiaľ iba vysvetlí, že priečinok treba pridať priamo v T3 Code.

### Agent a model

Zoznam agentov aj modelov ide priamo z T3 Code. Modely, ktoré T3 Code nepošle naraz, si služba dohľadá na pozadí, pri dlhom zozname sa preto niektoré ukážu až pri ďalšom otvorení. Modely skryté v T3 Code sa neukážu.

**Nastaviť model ako predvolený** uloží agenta a model pre všetky stroje. Prednosť má voľba zapamätaná pre kanál. Ak model na stroji chýba, okno to oznámi a vyberie iný.

### Opakované spustenie

Ak z rovnakých správ už vlákno vzniklo, okno ukáže odkaz naň a ďalšie spustíš cez **Spustiť ďalšie**. Ak sa po spustení nepodarilo uložiť voľbu alebo kópiu správ, služba to dokončí, keď príkaz na rovnakých správach spustíš znova. Keď T3 Code nepotvrdí zoznam strojov, načítaš ho znova cez **Obnoviť zoznam**.

Výber drží služba iba v pamäti, po reštarte je prázdny.

## Čo služba ukladá

V `AGENT_BRIDGE_DATA_DIR`, čitateľné iba pre teba:

- `agent-bridge.sqlite`: zapamätané voľby, predvolený model, spustené vlákna, kópie správ, z ktorých si vlákno spustil, a počet nových spojení s Discordom za posledný deň,
- `t3-session.json`: prihlásenie do T3 Code,
- `discord-connections.json`: počet nových spojení, spoločný so službou v Relay,
- `agent-bridge.lock`: zámok bežiacej služby.

Logy obsahujú iba udalosti a ID, nikdy text správ, cesty k priečinkom ani tokeny.

## Keď niečo nefunguje

| Problém                               | Riešenie                                                                                                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Príkazy v Discorde nevidno            | spusti `register-commands` a reštartuj Discord                                                                                                                         |
| Chyba prihlásenia do T3 Code          | zopakuj `t3-sign-in`, aj po zmene `T3_MCP_URL`                                                                                                                         |
| Chýba akcia Opraviť vo vlastnej vetve | prihlás sa cez `t3-sign-in --allow-edits`                                                                                                                              |
| `doctor` hlási denný limit spojení    | služba sa pripojí sama v uvedenom čase, zisti však v logu, prečo sa spojenie tak často prerušuje                                                                       |
| Služba skončila s kódom 78            | chybné nastavenie alebo neplatný token, spusti `doctor`. Na Linuxe ostane vypnutá, na macOS sa skúša spustiť znova každú minútu, kým chybu neopravíš alebo ju nevypneš |
