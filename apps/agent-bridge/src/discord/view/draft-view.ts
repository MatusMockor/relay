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

const retryView = (
  { id, revision }: LaunchDraft,
  control: DraftControl,
  text: string,
): MessageView => [
  textBlock(text),
  actionRow([
    button({
      label: 'Skúsiť znova',
      customId: controlId({ draftId: id, revision, control }),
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

const alreadyRunningView = (url: string): MessageView => [
  textBlock(
    'Toto zadanie už beží v T3 Code. Ak chceš ďalšie vlákno, spusti príkaz na správe znova.',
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
  const { loadFailure, phase, picker } = draft;
  if (phase.name === 'launching') {
    return launchingView();
  }
  if (phase.name === 'started') {
    return startedView(phase.projectTitle, phase.url, phase.choiceSaved);
  }
  if (phase.name === 'already-running') {
    return alreadyRunningView(phase.url);
  }
  if (phase.name === 'failed') {
    return retryView(draft, 'retry', failureText(phase));
  }
  if (loadFailure === 'sign-in-required') {
    return retryView(draft, 'reload', FAILURE_TEXTS[loadFailure]);
  }
  if (picker === null) {
    return retryView(draft, 'reload', 'Nepodarilo sa načítať stroje a projekty z T3 Code.');
  }
  return pickerView(draft, picker);
};

export const changedDraftView = (draft: LaunchDraft): MessageView => {
  const isPickerShown =
    draft.phase.name === 'choosing' && draft.picker !== null && draft.loadFailure === null;
  if (!isPickerShown) {
    return draftView(draft);
  }
  return [
    textBlock('Výber sa medzitým zmenil. Skontroluj ho a spusti znova.'),
    ...draftView(draft),
  ];
};
