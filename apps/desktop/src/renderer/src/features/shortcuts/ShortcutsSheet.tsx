import { useChatEnabled } from '@relay/client/react';
import { Kbd, Sheet } from '@relay/ui';
import { ALT, MOD } from '../../lib/platform-keys';
import { setUi } from '../../state/ui-store';
import { UNIFIED_G } from '../shell/split-keys';

type ShortcutGroup = readonly [string, readonly (readonly [string, readonly string[]])[]];

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  [
    'Zoznam',
    [
      ['Ďalšia / predchádzajúca', ['J', 'K']],
      ['Otvoriť konverzáciu', ['↵']],
      ['Ďalší split', ['Tab']],
      ['Predchádzajúci split', ['⇧', 'Tab']],
      ['Synchronizovať poštu', [`${MOD}R`]],
      ['Hľadať v pošte', [`${MOD}F`, '/']],
      ['Všetky výsledky v zozname', [`${MOD}↵`]],
    ],
  ],
  [
    'Akcie',
    [
      ['Hotovo', ['E']],
      ['Vrátiť z Hotovo, Archívu, Spamu alebo Koša', ['E']],
      ['Pripomenúť', ['H']],
      ['Presunúť do priečinka alebo štítka', ['V']],
      ['Štítok', ['L']],
      ['Odpovedať', ['R']],
      ['Odpovedať všetkým', ['⇧', 'R']],
      ['Preposlať', ['F']],
      ['Do koša', ['#']],
      ['Nahlásiť spam / Nie je spam', ['!']],
      ['Vrátiť poslednú akciu', ['Z']],
    ],
  ],
  [
    'Moje úlohy',
    [
      ['Priorita: Urgentná', ['P', '1']],
      ['Priorita: Vysoká', ['P', '2']],
      ['Priorita: Stredná', ['P', '3']],
      ['Priorita: Nízka', ['P', '4']],
      ['Priorita: Bez priority', ['P', '0']],
    ],
  ],
  [
    'Vlákno',
    [
      ['Späť do zoznamu', ['Esc']],
      ['Ďalšia / predchádzajúca', ['J', 'K']],
      ['Navrhnutá odpoveď', ['1', '2', '3']],
      ['Hotovo a ďalšia', ['E']],
    ],
  ],
  [
    'Písanie',
    [
      ['Nová správa', [`${MOD}N`]],
      ['Odoslať', [`${MOD}↵`]],
      ['Naplánovať odoslanie', [`${MOD}⇧↵`]],
      ['Napísať alebo upraviť s AI', [`${MOD}J`]],
      ['Kópia / Skrytá kópia', [`${MOD}⇧C`, `${MOD}⇧B`]],
      ['Priložiť súbory', [`${MOD}⇧A`]],
      ['Uložiť do Konceptov', ['Esc']],
    ],
  ],
  [
    'Účty',
    [
      ['Účty v poradí', [`${MOD}1`, '…', `${MOD}9`]],
      ['Všetky účty', [`${MOD}0`]],
      ['Prepínač účtov', ['klik vľavo hore']],
    ],
  ],
  [
    'Prejsť na',
    [
      ['Dôležité', ['G', 'I']],
      ['Moje úlohy', ['G', 'U']],
      ['Pripomenuté', ['G', 'H']],
      ['Hotovo', ['G', 'E']],
      ['Archív', ['G', 'A']],
      ['Odoslané', ['G', 'T']],
      ['Koncepty', ['G', 'D']],
      ['Naplánované', ['G', 'N']],
      ['Spam', ['G', 'P']],
      ['Kôš', ['G', 'K']],
    ],
  ],
  [
    'Panely a AI',
    [
      ['Priečinky vľavo', ['[']],
      ['Pravý panel', ['I']],
      ['Šírka panela na úchyte', ['←', '→']],
      ['Pôvodná šírka', ['dvojklik']],
      ['Kontakt / AI / Kalendár', [`${ALT}1`, `${ALT}2`, `${ALT}3`]],
      ['Spýtať sa AI v paneli', ['A']],
      ['Opýtať sa AI na označený text správy', ['Q']],
      ['Označiť slovo / riadok v odpovedi AI', ['←', '→', '↑', '↓']],
      ['Rozšíriť alebo skrátiť označenie', ['⇧', '←', '→']],
      ['Citovať / opýtať sa bokom', ['Q', 'B']],
    ],
  ],
  [
    'Všeobecné',
    [
      ['Príkazy', [`${MOD}K`]],
      ['Nastavenia', [`${MOD},`]],
      ['Späť', [`${MOD}[`]],
      ['Dopredu', [`${MOD}]`]],
      ['Klávesové skratky', ['?']],
    ],
  ],
];

const SLACK_GROUP: ShortcutGroup = [
  'Slack',
  [
    ['Všetky správy', ['G', UNIFIED_G]],
    ['Označiť konverzáciu ako prečítanú', ['E']],
    ['Písať do konverzácie', ['R']],
  ],
];

export function ShortcutsSheet() {
  const groups = useChatEnabled() ? [...SHORTCUT_GROUPS, SLACK_GROUP] : SHORTCUT_GROUPS;
  const close = () => {
    setUi({ overlay: null });
  };
  return (
    <Sheet
      label="Klávesové skratky"
      className="keys"
      onClose={close}
      onKey={(event) => {
        if (event.key !== '?') {
          return false;
        }
        event.preventDefault();
        close();
        return true;
      }}
    >
      <h2>
        Klávesové skratky <span>Kedykoľvek otvoríš cez ?</span>
      </h2>
      <div className="kgrid">
        {groups.map(([title, rows]) => (
          <div className="kg" key={title}>
            <h4>{title}</h4>
            {rows.map(([label, keys]) => (
              <div className="kr" key={label}>
                <span>{label}</span>
                <span className="kk">
                  <Kbd keys={keys} />
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
