import type { SourceKind } from '../contract';

const WITH_DIACRITICS =
  'Po slovensky s diakritikou, v prvej osobe jednotného čísla, stručne a prirodzene, bez nadpisov. Používaj iba krátky spojovník (-).';

export const DEFAULT_REPLY_STYLES: Readonly<Record<SourceKind, string>> = {
  discord:
    'Po slovensky bez diakritiky, v prvej osobe jednotného čísla, hovorovo a krátko, bez nadpisov. Používaj iba krátky spojovník (-).',
  slack: WITH_DIACRITICS,
  mail: WITH_DIACRITICS,
  own: 'Po slovensky s diakritikou, stručne a vecne. Používaj iba krátky spojovník (-).',
};
