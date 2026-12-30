import type { DiscordLaunchState } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { SERVICE_STATES, serviceDescription } from '../discord-launch/service-labels';

export type ServiceStep = 'setUp' | 'finish' | 'turnOn' | 'retry' | null;

export interface ServiceCard {
  readonly tone: StatusTone;
  readonly label: string;
  readonly text: string;
  readonly step: ServiceStep;
}

export const STEP_LABEL: Readonly<Record<Exclude<ServiceStep, null>, string>> = {
  setUp: 'Nastaviť službu',
  finish: 'Dokončiť nastavenie',
  turnOn: 'Zapnúť',
  retry: 'Skúsiť znova',
};

const TONE: Readonly<Record<DiscordLaunchState['service']['state'], StatusTone>> = {
  off: 'off',
  stopping: 'busy',
  connecting: 'busy',
  running: 'ok',
  'waiting-limit': 'warn',
  'sign-in-required': 'warn',
  error: 'bad',
};

const needsSignIn = ({ connection, service }: DiscordLaunchState): boolean =>
  service.state === 'sign-in-required' ||
  connection.state === 'missing' ||
  connection.state === 'expired';

const commandHint = ({ application, service }: DiscordLaunchState): string =>
  service.state === 'running' && application?.commandsRegistered === false
    ? 'Ak príkaz v Discorde nevidíš, zaregistruj ho v nastaveniach služby.'
    : '';

const problemText = (state: DiscordLaunchState, text: string): string =>
  state.service.lastProblem === null ? text : `${state.service.lastProblem.message} ${text}`;

export const serviceCard = (state: DiscordLaunchState, isSlow: boolean): ServiceCard => {
  const { application, enabled, service } = state;
  if (application === null) {
    return {
      tone: 'off',
      label: 'Nenastavené',
      text: 'Kontroly spúšťa tvoja Discord aplikácia. Nastavíš ju raz.',
      step: 'setUp',
    };
  }
  const label = SERVICE_STATES[service.state];
  const text = [serviceDescription(service, isSlow), commandHint(state)].join(' ').trim();
  if (service.state === 'error') {
    return { tone: 'bad', label, text: problemText(state, text), step: 'retry' };
  }
  if (needsSignIn(state)) {
    return {
      tone: 'warn',
      label: 'Nedokončené',
      text: 'Chýba prihlásenie služby do T3 Code. Bez neho sa kontroly nedajú spustiť.',
      step: 'finish',
    };
  }
  return { tone: TONE[service.state], label, text, step: enabled ? null : 'turnOn' };
};
