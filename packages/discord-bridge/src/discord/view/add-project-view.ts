import { folderNameOf } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import { optionValueOf } from '../picker/option-value';
import type { PickerState } from '../picker/picker-state';
import type { AddRefusalReason, ProjectAdding } from '../projects/project-adding';
import type { MessageView } from '../rest/interaction-api';
import { plainText } from '../text/markdown';
import { cancelButton } from './cancel-button';
import { actionRow, button, textBlock, type ButtonInput } from './components';
import { controlId, type AddProjectControl } from './control-id';
import { selectField } from './select-field';
import { signInText } from './sign-in-advice';

type AddButton = Omit<ButtonInput, 'customId'> & { control: AddProjectControl };
type Browsing = Extract<ProjectAdding, { name: 'browsing' }>;
type Refused = Extract<ProjectAdding, { name: 'refused' }>;

const PATH_TEXT_LIMIT = 1024;
const NAME_LIMIT = 100;

const BACK: AddButton = { label: 'Späť', control: 'add-back' };
const ENTER_PATH: AddButton = { label: 'Zadať cestu…', control: 'add-path' };

const FAILURES: Readonly<Record<Exclude<AddRefusalReason, 'sign-in-required'>, string>> = {
  'access-denied':
    'Na pridanie projektu treba do T3 Code plný prístup (full-access) a toto prihlásenie ho na vybranom stroji nemá. Pridaj priečinok priamo v T3 Code a o chvíľu otvor výber znova.',
  'machine-offline': 'Vybraný stroj je offline, projekt sa nepridal. Zapni ho a skús to znova.',
  'machine-expired':
    'Prepojenie s vybraným strojom vypršalo, projekt sa nepridal. Obnov ho v T3 Code a skús to znova.',
  'invalid-path':
    'Toto nie je platná cesta. Zadaj celú cestu k priečinku od koreňa disku, bez skratky ~.',
  'folder-missing': 'Taký priečinok na vybranom stroji nie je. Skontroluj cestu.',
  'folder-not-allowed':
    'Na tomto stroji sa dá pridať iba viditeľný priečinok v tvojom domovskom priečinku. Skontroluj cestu.',
  'project-hidden':
    'Tento priečinok už v T3 Code projekt má, ale v zozname nie je, napríklad je archivovaný. Obnov ho v T3 Code.',
  refused: 'T3 Code tento priečinok ako projekt neprijal.',
  uncertain:
    'T3 Code neodpovedal, takže projekt možno vznikol. V zozname zatiaľ nie je. Ďalší pokus najprv znova skontroluje zoznam.',
  unavailable: 'T3 Code teraz neodpovedá, projekt sa nepridal. Skús to znova o chvíľu.',
};

const refusalText = ({ signInAdvice }: LaunchDraft, reason: AddRefusalReason): string =>
  reason === 'sign-in-required' ? signInText(signInAdvice) : FAILURES[reason];

const RETRYABLE: ReadonlySet<AddRefusalReason> = new Set([
  'sign-in-required',
  'machine-offline',
  'machine-expired',
  'uncertain',
  'unavailable',
]);

const PATH_IS_WRONG: ReadonlySet<AddRefusalReason> = new Set([
  'invalid-path',
  'folder-missing',
  'folder-not-allowed',
  'refused',
]);

const buttonRow = (draft: LaunchDraft, buttons: readonly AddButton[]): MessageView => {
  const { id: draftId, revision } = draft;
  return [
    actionRow([
      ...buttons.map(({ control, ...input }) =>
        button({ ...input, customId: controlId({ draftId, revision, control }) }),
      ),
      cancelButton(draft),
    ]),
  ];
};

const machineLabel = ({ catalog, choice }: PickerState): string =>
  catalog.machines.find(({ environmentId }) => environmentId === choice.environmentId)?.label ?? '';

const heading = (picker: PickerState, lines: readonly string[]): MessageView => [
  textBlock(
    ['### Pridať projekt', `Stroj: ${plainText(machineLabel(picker), NAME_LIMIT)}`, ...lines].join(
      '\n',
    ),
  ),
];

const pathText = (path: string): string => plainText(path, PATH_TEXT_LIMIT);

const browsingView = (
  draft: LaunchDraft,
  picker: PickerState,
  { isUnreadable, listing, page }: Browsing,
): MessageView => {
  const { id: draftId, revision } = draft;
  return [
    ...heading(picker, [`Otvorený priečinok: ${pathText(listing.path)}`]),
    ...selectField({
      customId: controlId({ draftId, revision, control: 'add-open' }),
      title: 'Priečinky',
      placeholder: 'Otvor priečinok',
      emptyText: 'Ďalšie priečinky tu nie sú.',
      options: listing.folders.map((name) => ({
        value: optionValueOf.child(name),
        label: name,
        description: null,
      })),
      selected: null,
      page,
    }),
    ...(isUnreadable ? [textBlock('Priečinok sa nedá otvoriť.')] : []),
    ...buttonRow(draft, [
      {
        label: 'Použiť tento priečinok',
        control: 'add-use',
        primary: true,
        disabled: listing.parent === null,
      },
      { label: 'O úroveň vyššie', control: 'add-up', disabled: listing.parent === null },
      ENTER_PATH,
      BACK,
    ]),
  ];
};

const confirmingView = (draft: LaunchDraft, picker: PickerState, path: string): MessageView => [
  ...heading(picker, [
    `Názov: ${plainText(folderNameOf(path), NAME_LIMIT)}`,
    `Priečinok: ${pathText(path)}`,
    'Priečinok sa pridá do T3 Code ako projekt. Žiadne vlákno sa tým nespustí.',
  ]),
  ...buttonRow(draft, [
    { label: 'Pridať projekt', control: 'add-confirm', primary: true },
    ENTER_PATH,
    BACK,
  ]),
];

const refusedView = (
  draft: LaunchDraft,
  picker: PickerState,
  { path, reason }: Refused,
): MessageView => {
  const canRetry = path !== null && RETRYABLE.has(reason);
  const label = reason === 'uncertain' ? 'Overiť a skúsiť znova' : 'Skúsiť znova';
  return [
    ...heading(picker, [...(path === null ? [] : [pathText(path)]), refusalText(draft, reason)]),
    ...buttonRow(draft, [
      ...(canRetry ? [{ label, control: 'add-confirm' as const, primary: true }] : []),
      ...(PATH_IS_WRONG.has(reason) ? [ENTER_PATH] : []),
      BACK,
    ]),
  ];
};

export const addProjectView = (
  draft: LaunchDraft,
  picker: PickerState,
  adding: ProjectAdding,
): MessageView => {
  if (adding.name === 'browsing') {
    return browsingView(draft, picker, adding);
  }
  if (adding.name === 'confirming') {
    return confirmingView(draft, picker, adding.path);
  }
  if (adding.name === 'refused') {
    return refusedView(draft, picker, adding);
  }
  return [textBlock('Pridávam projekt...')];
};
