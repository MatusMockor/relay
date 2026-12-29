import type { SourceKind } from '../contract';

export type PromptStyle = Readonly<Record<SourceKind, string>>;

const WRITTEN_STYLE =
  'Píš po slovensky s diakritikou, v prvej osobe jednotného čísla, stručne a prirodzene. Bez nadpisov, používaj iba krátky spojovník (-).';

export const DEFAULT_PROMPT_STYLE: PromptStyle = {
  discord:
    'Píš po slovensky bez diakritiky, v prvej osobe jednotného čísla, hovorovo a krátko. Bez nadpisov, používaj iba krátky spojovník (-).',
  slack: WRITTEN_STYLE,
  mail: WRITTEN_STYLE,
};
