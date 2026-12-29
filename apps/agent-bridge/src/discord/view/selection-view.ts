import type { AddResult } from '../selection/message-selection';
import type { MessageView } from '../rest/interaction-api';
import { actionRow, button, textBlock } from './components';
import { CLEAR_SELECTION_ID } from './control-id';

const selectionText = ({ status, count }: AddResult): string => {
  if (status === 'full') {
    return `Výber je plný, táto správa sa nepridala. Počet vybraných správ: ${count}`;
  }
  return `Počet vybraných správ: ${count}`;
};

export const selectionView = (result: AddResult): MessageView => [
  textBlock(selectionText(result)),
  actionRow([button({ label: 'Zrušiť výber', customId: CLEAR_SELECTION_ID })]),
];

export const clearedSelectionView = (): MessageView => [textBlock('Výber je zrušený.')];
