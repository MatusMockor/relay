# Agent bridge

Malá služba, ktorá z Discord správy spustí vlákno v T3 Code. Klikneš pravým na správu, vyberieš projekt, stroj, agenta a akciu, a dostaneš odkaz na bežiace vlákno. Výber vidíš iba ty. Služba nikdy nič nenapíše do kanála a odpoveď posielaš sám.

Beží na stroji, kde beží T3 Code. Potrebuje Node 22 alebo novší a `pnpm install` v koreni repozitára.

Všetky príkazy nižšie spúšťaj z priečinka `apps/agent-bridge`.

## 1. Discord aplikácia

Vytvor novú aplikáciu iba pre túto službu. `register-commands` nahradí **všetky** príkazy aplikácie, takže v aplikácii, ktorú už používaš na niečo iné, by jej príkazy zmizli.

1. Na <https://discord.com/developers/applications> klikni na **New Application** a zadaj názov.
2. **General Information**: skopíruj **Application ID**. **Interactions Endpoint URL** nechaj prázdne.
3. **Installation**: zapni **User Install**, vypni **Guild Install**, **Install Link** nastav na **None** a ulož.
4. **Bot**: vypni **Public Bot**. Všetky **Privileged Gateway Intents** nechaj vypnuté.
5. **Bot** > **Reset Token**: token vlož rovno do súboru z kroku 2 nižšie. Nikam inam ho neposielaj.
6. V Discorde zapni **Režim vývojára** (Nastavenia > Rozšírené), klikni pravým na svoj profil a skopíruj **ID používateľa**.
7. Otvor tento odkaz s doplneným Application ID a pridaj si aplikáciu:
   `https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&integration_type=1&scope=applications.commands`

Ak krok 7 pri vypnutom **Public Bot** zlyhá, zapni ho, aplikáciu si pridaj a znova ho vypni.

## 2. Nastavenie

```sh
mkdir -p -m 700 ~/.config/agent-bridge
install -m 600 deploy/env.example ~/.config/agent-bridge/env
install -m 600 /dev/null ~/.config/agent-bridge/discord-token
```

Do `discord-token` vlož token bota. V súbore `env` doplň hodnoty (cesty píš celé, `~` tu nefunguje):

| Premenná                  | Význam                                                          |
| ------------------------- | --------------------------------------------------------------- |
| `DISCORD_APPLICATION_ID`  | Application ID z kroku 1                                        |
| `DISCORD_OWNER_ID`        | tvoje ID používateľa, nikto iný službu nepoužije                |
| `DISCORD_BOT_TOKEN_FILE`  | cesta k súboru `discord-token`                                  |
| `AGENT_BRIDGE_DATA_DIR`   | priečinok pre databázu a prihlásenie do T3 Code                 |
| `T3_MCP_URL`              | adresa T3 Code, predvolene lokálny stroj                        |
| `AGENT_BRIDGE_STYLE_FILE` | nepovinné: textový súbor s pokynom, ako má znieť návrh odpovede |

Namiesto `DISCORD_BOT_TOKEN_FILE` sa dá použiť `DISCORD_BOT_TOKEN`, súbor je však bezpečnejší. Iné umiestnenie súboru `env` nastavíš premennou `AGENT_BRIDGE_ENV_FILE`.

Priečinok `AGENT_BRIDGE_DATA_DIR` musí patriť tebe a nesmie byť prístupný iným. Ak ešte neexistuje, služba si ho vytvorí. Existujúcemu nastav práva cez `chmod 700`. Databáza, prihlásenie ani súbor s tokenom nesmú byť symbolické odkazy.

## 3. Prihlásenie a kontrola

```sh
bin/agent-bridge register-commands
t3 auth pairing create --scope orchestration:read --scope orchestration:operate --ttl 5m --label agent-bridge
bin/agent-bridge t3-sign-in
bin/agent-bridge doctor
```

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

Po zmene verzie Node alebo presune repozitára vytvor súbor služby znova.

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

## Používanie

1. Voliteľne pri viacerých správach zvoľ **Pridať do výberu**.
2. Pri poslednej správe zvoľ **Skontrolovať v kóde**.
3. Skontroluj projekt, stroj, agenta a akciu a klikni na **Spustiť**.

Ak z rovnakých správ už vlákno vzniklo, okno ukáže odkaz naň a ďalšie spustíš cez **Spustiť ďalšie**. Keď T3 Code nepotvrdí zoznam strojov, načítaš ho znova cez **Obnoviť zoznam**.

Výber drží služba iba v pamäti, po reštarte je prázdny.

## Čo služba ukladá

V `AGENT_BRIDGE_DATA_DIR`, čitateľné iba pre teba:

- `agent-bridge.sqlite`: zapamätané voľby, spustené vlákna a kópie správ, z ktorých si vlákno spustil,
- `t3-session.json`: prihlásenie do T3 Code.

Logy obsahujú iba udalosti a ID, nikdy text správ ani tokeny.

## Keď niečo nefunguje

| Problém                               | Riešenie                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| Príkazy v Discorde nevidno            | spusti `register-commands` a reštartuj Discord                                          |
| Chyba prihlásenia do T3 Code          | zopakuj `t3-sign-in`, aj po zmene `T3_MCP_URL`                                          |
| Chýba akcia Opraviť vo vlastnej vetve | prihlás sa cez `t3-sign-in --allow-edits`                                               |
| Služba skončila s kódom 78            | chybné nastavenie alebo neplatný token, spusti `doctor`. Sama sa nereštartuje na Linuxe |
