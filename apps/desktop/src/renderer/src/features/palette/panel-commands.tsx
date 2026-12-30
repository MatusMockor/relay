import { Icon, Spark } from '@relay/ui';
import { ALT } from '../../lib/platform-keys';
import { setUi } from '../../state/ui-store';
import { openRight, toggleRight } from '../mail/navigation';
import type { Command } from './command';
import { DEFAULT_WIDTHS } from '../shell/panel-widths';

export interface PanelState {
  readonly leftVisible: boolean;
  readonly rightOpen: boolean;
}

export const panelCommands = ({ leftVisible, rightOpen }: PanelState): Command[] => [
  {
    id: 'left',
    label: leftVisible ? 'Skryť ľavý panel' : 'Zobraziť ľavý panel',
    keys: ['['],
    icon: <Icon name="panelLeft" />,
    alias: 'lavy panel sidebar priecinky zdroje',
    run: () => {
      setUi({ leftUser: !leftVisible });
    },
  },
  {
    id: 'right',
    label: rightOpen ? 'Skryť pravý panel' : 'Zobraziť pravý panel',
    keys: ['I'],
    icon: <Icon name="panelRight" />,
    alias: 'pravy panel sidebar',
    run: toggleRight,
  },
  {
    id: 'tab-contact',
    label: 'Pravý panel: Kontakt',
    keys: [`${ALT}1`],
    icon: <Icon name="user" />,
    alias: 'zalozka kontakt',
    run: () => {
      openRight('contact');
    },
  },
  {
    id: 'tab-ai',
    label: 'Pravý panel: AI',
    keys: [`${ALT}2`],
    icon: <Spark />,
    alias: 'zalozka ai',
    run: () => {
      openRight('ai');
    },
  },
  {
    id: 'tab-calendar',
    label: 'Pravý panel: Kalendár',
    keys: [`${ALT}3`],
    icon: <Icon name="calendar" />,
    alias: 'zalozka kalendar',
    run: () => {
      openRight('calendar');
    },
  },
  {
    id: 'reset-widths',
    label: 'Obnoviť šírky panelov',
    keys: [],
    icon: <Icon name="panelLeft" />,
    alias: 'sirka panel resize predvolene',
    run: () => {
      setUi({ widths: DEFAULT_WIDTHS });
    },
  },
];
