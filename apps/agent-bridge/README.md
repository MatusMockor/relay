# Agent bridge

Malá služba, ktorá z Discord správy spustí vlákno v T3 Code. Klikneš pravým na správu, vyberieš projekt, stroj, agenta a akciu, a dostaneš odkaz na bežiace vlákno. Výber vidíš iba ty. Služba nikdy nič nenapíše do kanála a odpoveď posielaš sám.

Beží na stroji, kde beží T3 Code. Potrebuje Node 22 alebo novší a `pnpm install` v koreni repozitára.

Všetky príkazy nižšie spúšťaj z priečinka `apps/agent-bridge`.

## 1. Discord aplikácia

Vytvor novú aplikáciu iba pre túto službu. Registrácia príkazov nahradí **všetky** príkazy aplikácie, takže v aplikácii, ktorú už používaš na niečo iné, by jej príkazy zmizli.

1. Na <https://discord.com/developers/applications> klikni na **New Application** a zadaj názov.
2. **General Information**: **Interactions Endpoint URL** nechaj prázdne.
3. **Installation**: zapni **User Install**, vypni **Guild Install**, **Install Link** nastav na **None** a ulož.
4. **Bot**: vypni **Public Bot**. Všetky **Privileged Gateway Intents** nechaj vypnuté.
5. **Bot** > **Reset Token**: token vlož rovno do setupu v kroku 2. Nikam inam ho neposielaj.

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

Setup môžeš spustiť znova. Existujúce nastavenie prepíše až po potvrdení a hodnoty, ktoré nemeníš, nechá tak. Keď ho zrušíš cez Ctrl+C pred uložením, nezmení sa nič.

Databázu a prihlásenie do T3 Code ukladá služba do `~/.local/share/agent-bridge` (na Linuxe aj na macOS, prednosť má `XDG_DATA_HOME`). Iný priečinok nastavíš premennou `AGENT_BRIDGE_DATA_DIR` v súbore `env`.

**Bez terminálu.** Token si setup prečíta zo súboru, ktorý patrí tebe a má práva `600`. Token nikdy nepíš priamo do príkazu:

```sh
bin/agent-bridge setup --token-file /cela/cesta/k/tokenu --yes
```

`--yes` potvrdí nájdeného vlastníka aj zmenu existujúceho nastavenia a ďalšie kroky preskočí. Bez neho setup číta odpovede po riadkoch zo vstupu.

### Ručné nastavenie

Namiesto setupu môžeš súbory pripraviť sám:

```sh
mkdir -p -m 700 ~/.config/agent-bridge
install -m 600 deploy/env.example ~/.config/agent-bridge/env
install -m 600 /dev/null ~/.config/agent-bridge/discord-token
```

Do `discord-token` vlož token bota. V súbore `env` doplň hodnoty (cesty píš celé, `~` tu nefunguje):

| Premenná                  | Význam                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `DISCORD_APPLICATION_ID`  | **Application ID** z **General Information**                                                                                |
| `DISCORD_OWNER_ID`        | tvoje ID používateľa, nikto iný službu nepoužije. V Discorde zapni **Režim vývojára** a skopíruj ho pravým klikom na profil |
| `DISCORD_BOT_TOKEN_FILE`  | cesta k súboru `discord-token`                                                                                              |
| `AGENT_BRIDGE_DATA_DIR`   | priečinok pre databázu a prihlásenie do T3 Code                                                                             |
| `T3_MCP_URL`              | adresa T3 Code, predvolene lokálny stroj                                                                                    |
| `AGENT_BRIDGE_STYLE_FILE` | nepovinné: textový súbor s pokynom, ako má znieť návrh odpovede                                                             |

Namiesto `DISCORD_BOT_TOKEN_FILE` sa dá použiť `DISCORD_BOT_TOKEN`, súbor je však bezpečnejší. Iné umiestnenie súboru `env` nastavíš premennou `AGENT_BRIDGE_ENV_FILE` (celá cesta).

Súbor `env` musí byť obyčajný súbor (nie symbolický odkaz), patriť tebe a mať práva `600`. Inak sa služba nespustí a napíše dôvod. Načítajú sa z neho iba premenné z tabuľky a `DISCORD_BOT_TOKEN`, ostatné (napríklad `NODE_OPTIONS`) sa ignorujú. Hodnota nastavená priamo v prostredí má prednosť.

Priečinok `AGENT_BRIDGE_DATA_DIR` musí patriť tebe a nesmie byť prístupný iným. Ak ešte neexistuje, služba si ho vytvorí. Existujúcemu nastav práva cez `chmod 700`. Priečinok, databáza, prihlásenie ani súbor s tokenom nesmú byť symbolické odkazy. Nadradený priečinok odkazom byť môže.

## 3. Prihlásenie a kontrola

Toto spraví setup za teba. Samostatné príkazy použi, keď si niektorý krok preskočil alebo ho treba zopakovať:

```sh
bin/agent-bridge register-commands
t3 auth pairing create --scope orchestration:read --scope orchestration:operate --ttl 5m --label agent-bridge
bin/agent-bridge t3-sign-in
bin/agent-bridge doctor
```

- Aplikáciu si pridáš cez odkaz, ktorý vypíše setup. Pri ručnom nastavení doň doplň Application ID:
  `https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&integration_type=1&scope=applications.commands`
  Ak to pri vypnutom **Public Bot** zlyhá, zapni ho, aplikáciu si pridaj a znova ho vypni.
- `register-commands` nahradí všetky príkazy tejto Discord aplikácie. Stačí ho spustiť raz a potom po zmene názvov príkazov. Reštartuj Discord. Príkazy nájdeš pri správe v ponuke **Aplikácie**.
- `t3-sign-in` si vypýta párovací kód z príkazu `t3 auth pairing create`. Kód platí 5 minút a pri písaní sa nezobrazí.
- Ak príkaz `t3` nemáš (na macOS bežné, keď používaš iba aplikáciu), vytvor kód v T3 Code v **Settings** > **Sharing & access**. Vyber úroveň **Supervised**, pre `--allow-edits` úroveň, ktorá povoľuje úpravy súborov. Kód potom vlož do `t3-sign-in`.
- Predvolené prihlásenie dovolí iba kontrolu a návrh opravy. Ak chceš aj akciu **Opraviť vo vlastnej vetve**, použi `bin/agent-bridge t3-sign-in --allow-edits`.
- `doctor` nič neposiela. Ukáže, čo treba opraviť.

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

Služba do repozitára nič nezapisuje, stačí jej právo na čítanie. Zapisuje iba do `AGENT_BRIDGE_DATA_DIR`.

Pri vypnutí počká služba na rozbehnuté spustenie vlákna najviac 85 sekúnd, preto má v súbore služby limit 90 sekúnd. Ak to nestihne, spustenie ostane v databáze ako nepotvrdené a pri ďalšom otvorení správy sa overí.

Po zmene verzie Node, presune repozitára alebo zmene šablóny v `deploy` vytvor súbor služby znova.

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

```sh
render deploy/agent-bridge.plist.template > ~/Library/LaunchAgents/relay.agent-bridge.plist
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/relay.agent-bridge.plist
```

Log je v `AGENT_BRIDGE_DATA_DIR/agent-bridge.log`. Službu vypneš cez `launchctl bootout "gui/$(id -u)/relay.agent-bridge"`.

## Denný limit spojení

Discord povolí botovi obmedzený počet nových spojení za deň (zvyčajne 1000) a po prekročení zruší jeho token. Služba si ich preto počíta aj cez reštarty a poslednú desatinu nechá ako rezervu. Keď sa k nej dostane, s novým spojením počká. V logu je vtedy udalosť `gateway-identify-wait` s časom `until` a rovnaký čas ukáže aj `doctor`. Obnovenie prerušeného spojenia sa do limitu nepočíta.

Ak sa tento počet nedá prečítať alebo uložiť, služba nové spojenie neotvorí a databázu skúša znova, najneskôr každú minútu. V logu je vtedy udalosť `persistence-failed` s krokom `identify-count` a `doctor` ukáže `[POZOR]` pri Discorde.

## Používanie

1. Voliteľne pri viacerých správach zvoľ **Pridať do výberu**.
2. Pri poslednej správe zvoľ **Skontrolovať v kóde**.
3. Skontroluj projekt, stroj, agenta a akciu a klikni na **Spustiť**.

Ak z rovnakých správ už vlákno vzniklo, okno ukáže odkaz naň a ďalšie spustíš cez **Spustiť ďalšie**. Ak sa po spustení nepodarilo uložiť voľbu alebo kópiu správ, služba to dokončí, keď príkaz na rovnakých správach spustíš znova. Keď T3 Code nepotvrdí zoznam strojov, načítaš ho znova cez **Obnoviť zoznam**.

Výber drží služba iba v pamäti, po reštarte je prázdny.

## Čo služba ukladá

V `AGENT_BRIDGE_DATA_DIR`, čitateľné iba pre teba:

- `agent-bridge.sqlite`: zapamätané voľby, spustené vlákna, kópie správ, z ktorých si vlákno spustil, a počet nových spojení s Discordom za posledný deň,
- `t3-session.json`: prihlásenie do T3 Code.

Logy obsahujú iba udalosti a ID, nikdy text správ ani tokeny.

## Keď niečo nefunguje

| Problém                               | Riešenie                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Príkazy v Discorde nevidno            | spusti `register-commands` a reštartuj Discord                                                   |
| Chyba prihlásenia do T3 Code          | zopakuj `t3-sign-in`, aj po zmene `T3_MCP_URL`                                                   |
| Chýba akcia Opraviť vo vlastnej vetve | prihlás sa cez `t3-sign-in --allow-edits`                                                        |
| `doctor` hlási denný limit spojení    | služba sa pripojí sama v uvedenom čase, zisti však v logu, prečo sa spojenie tak často prerušuje |
| Služba skončila s kódom 78            | chybné nastavenie alebo neplatný token, spusti `doctor`. Sama sa nereštartuje na Linuxe          |
