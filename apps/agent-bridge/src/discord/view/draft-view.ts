import type { DraftPhase, LaunchDraft } from '../draft/launch-draft';
import type { MessageView } from '../rest/interaction-api';
import { plainText } from '../text/markdown';
import { actionRow, button, linkButton, textBlock } from './components';
import { controlId, type DraftControl } from './control-id';
import { FAILURE_TEXTS } from './labels';
import { pickerView } from './picker-view';

const PROJECT_TITLE_LIMIT = 200;
const DETAIL_LIMIT = 500;

export const launchingView = (): MessageView => [textBlock('Spúšťam...')];

export const expiredView = (): MessageView => [
  textBlock('Tento výber už vypršal. Spusti príkaz na správe znova.'),
];

const retryView = (draftId: string, control: DraftControl, text: string): MessageView => [
  textBlock(text),
  actionRow([
    button({
      label: 'Skúsiť znova',
      customId: controlId({ draftId, revision: 0, control }),
      primary: true,
    }),
  ]),
];

const startedView = (projectTitle: string, url: string, choiceSaved: boolean): MessageView => [
  textBlock(
    [
      `Vlákno beží v projekte ${plainText(projectTitle, PROJECT_TITLE_LIMIT)}.`,
      ...(choiceSaved ? [] : ['Voľbu sa nepodarilo zapamätať.']),
    ].join('\n'),
  ),
  actionRow([linkButton('Otvoriť vlákno', url)]),
];

const failureText = ({ reason, detail }: Extract<DraftPhase, { name: 'failed' }>): string => {
  if (reason !== 'unavailable' || detail === '') {
    return FAILURE_TEXTS[reason];
  }
  return `${FAILURE_TEXTS[reason]}\n${plainText(detail, DETAIL_LIMIT)}`;
};

export const draftView = (draft: LaunchDraft): MessageView => {
  const { id, phase, picker } = draft;
  if (phase.name === 'launching') {
    return launchingView();
  }
  if (phase.name === 'started') {
    return startedView(phase.projectTitle, phase.url, phase.choiceSaved);
  }
  if (phase.name === 'failed') {
    return retryView(id, 'retry', failureText(phase));
  }
  if (picker === null) {
    return retryView(id, 'reload', 'Nepodarilo sa načítať stroje a projekty z T3 Code.');
  }
  return pickerView(draft, picker);
};

export const changedPickerView = (draft: LaunchDraft): MessageView => [
  textBlock('Výber sa medzitým zmenil. Skontroluj ho a spusti znova.'),
  ...draftView(draft),
];
