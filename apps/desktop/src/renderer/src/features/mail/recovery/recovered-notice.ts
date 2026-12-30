import type { RecoveryCopy } from '@relay/shared';
import { mailName } from '../../../state/mail-name';
import type { SendState } from './send-state';

const HERE = 'ostal odložený v tomto počítači.';

export const recoveredNoticeOf = ({ content, stage }: RecoveryCopy, state: SendState): string => {
  const name = mailName(content.subject);
  if (stage === 'writing') {
    return `Mail ${name} sa nepodarilo uložiť. Text ${HERE}`;
  }
  if (state === 'not_sent') {
    return `Mail ${name} sa v Odoslaných nenašiel. Text ${HERE}`;
  }
  return `Nie je isté, či sa mail ${name} odoslal. Pozri Odoslané, text ${HERE}`;
};
