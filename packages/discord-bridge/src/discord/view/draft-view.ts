import type { DraftPhase, LaunchDraft } from '../draft/launch-draft';
import type { MessageView } from '../rest/interaction-api';
import { plainText } from '../text/markdown';
import { addProjectView } from './add-project-view';
import { cancelButton } from './cancel-button';
import { cancelledView } from './cancelled-view';
import { actionRow, button, linkButton, textBlock } from './components';
import { controlId, type DraftControl } from './control-id';
import { CHOICE_NOT_SAVED, FAILURE_TEXTS } from './labels';
import { earlierNotice } from './picker-notices';
import { pickerView } from './picker-view';
import { signInText } from './sign-in-advice';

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
    cancelButton({ id, revision }),
  ]),
];

const reloadView = (draft: LaunchDraft, text: string): MessageView => [
  ...earlierNotice(draft),
  ...retryView(draft, 'reload', text),
];

const startedView = (projectTitle: string, url: string, choiceSaved: boolean): MessageView => [
  textBlock(
    [
      `Vlákno beží v projekte ${plainText(projectTitle, PROJECT_TITLE_LIMIT)}.`,
      ...(choiceSaved ? [] : [CHOICE_NOT_SAVED]),
    ].join('\n'),
  ),
  actionRow([linkButton('Otvoriť vlákno', url)]),
];

const failureText = (
  { signInAdvice }: LaunchDraft,
  { reason, detail }: Extract<DraftPhase, { name: 'failed' }>,
): string => {
  if (reason === 'sign-in-required') {
    return signInText(signInAdvice);
  }
  if (reason !== 'unavailable' || detail === '') {
    return FAILURE_TEXTS[reason];
  }
  return `${FAILURE_TEXTS[reason]}\n${plainText(detail, DETAIL_LIMIT)}`;
};

export const draftView = (draft: LaunchDraft): MessageView => {
  const { adding, loadFailure, phase, picker } = draft;
  if (phase.name === 'launching') {
    return launchingView();
  }
  if (phase.name === 'cancelled') {
    return cancelledView(draft);
  }
  if (phase.name === 'started') {
    return startedView(phase.projectTitle, phase.url, phase.choiceSaved);
  }
  if (phase.name === 'failed') {
    return retryView(draft, 'retry', failureText(draft, phase));
  }
  if (loadFailure === 'sign-in-required') {
    return reloadView(draft, signInText(draft.signInAdvice));
  }
  if (picker === null) {
    return reloadView(draft, 'Nepodarilo sa načítať stroje a projekty z T3 Code.');
  }
  return adding === null ? pickerView(draft, picker) : addProjectView(draft, picker, adding);
};

export const changedDraftView = (draft: LaunchDraft): MessageView => {
  const isPickerShown =
    draft.phase.name === 'choosing' &&
    draft.picker !== null &&
    draft.loadFailure === null &&
    draft.adding === null;
  if (!isPickerShown) {
    return draftView(draft);
  }
  return [
    textBlock('Výber sa medzitým zmenil. Skontroluj ho a spusti znova.'),
    ...draftView(draft),
  ];
};
