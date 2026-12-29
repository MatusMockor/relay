import type { AddResult, ClearResult, SelectionState } from '../selection/message-selection';
import type { MessageView } from '../rest/interaction-api';
import { CANCEL_LABEL } from './cancel-button';
import { NOTHING_STARTED } from './cancelled-view';
import { actionRow, button, textBlock } from './components';
import { clearSelectionId } from './control-id';

const withClearButton = (text: string, selection: SelectionState): MessageView => [
  textBlock(`${text}Počet vybraných správ: ${selection.count}`),
  actionRow([button({ label: CANCEL_LABEL, customId: clearSelectionId(selection) })]),
];

export const selectionView = ({ status, selection }: AddResult): MessageView =>
  withClearButton(status === 'full' ? 'Výber je plný, táto správa sa nepridala. ' : '', selection);

export const clearResultView = (result: ClearResult): MessageView => {
  if (result.status === 'changed') {
    return withClearButton('Výber sa medzitým zmenil.\n', result.selection);
  }
  return [textBlock(result.status === 'empty' ? 'Výber je už prázdny.' : NOTHING_STARTED)];
};
