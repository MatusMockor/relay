import {
  type InspectionFailure,
  PORTAL_URL,
  SETTING_PLACES,
  type SettingConcern,
} from '@relay/discord-bridge/notices';
import type { Dialog } from './dialog';

const FAILURES: Readonly<Record<InspectionFailure, string>> = {
  'invalid-token': 'Discord token odmietol. V Developer Portáli vytvor nový: Bot > Reset Token.',
  unreachable: 'Discord neodpovedá. Skontroluj pripojenie na internet a spusti setup znova.',
  'unexpected-response':
    'Discord odpovedal nečakane, údaje aplikácie sa nedajú overiť. Skús to neskôr alebo nastav službu ručne podľa README.',
};

export const describeInspectionFailure = (failure: InspectionFailure): string => FAILURES[failure];

const placesOf = (concerns: readonly SettingConcern[], state: SettingConcern['state']): string[] =>
  concerns
    .filter((concern) => concern.state === state)
    .map(({ setting }) => `  - ${SETTING_PLACES[setting]}`);

export const tellConcerns = (
  dialog: Dialog,
  applicationId: string,
  concerns: readonly SettingConcern[],
): void => {
  if (concerns.length === 0) {
    dialog.tell('[OK] Nastavenie aplikácie v Developer Portáli je správne.');
    return;
  }
  const wrong = placesOf(concerns, 'wrong');
  const unverified = placesOf(concerns, 'unverified');
  dialog.tell(`Developer Portál: ${PORTAL_URL}/${applicationId}`);
  if (wrong.length > 0) {
    dialog.tell(['[POZOR] Toto oprav, setup to sám nemení:', ...wrong].join('\n'));
  }
  if (unverified.length > 0) {
    dialog.tell(['[POZOR] Toto Discord neuviedol, over to:', ...unverified].join('\n'));
  }
};
