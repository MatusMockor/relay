import type { Draft } from '@relay/shared';
import { mailName } from '../../state/mail-name';
import type { ReturnedSend } from './returned-sends';

export const SHOWN_AT_ONCE = 3;

export interface ReturnedNotice {
  readonly key: string;
  readonly message: string;
  readonly draft: Draft | null;
  readonly sends: readonly ReturnedSend[];
}

export const isGone = (send: ReturnedSend, drafts: readonly Draft[]): boolean =>
  send.draftId !== null && !drafts.some(({ id }) => id === send.draftId);

const messageOf = ({ uncertain, subject }: ReturnedSend, draft: Draft | null): string => {
  const name = mailName(draft?.subject ?? subject);
  if (uncertain) {
    const where = draft === null ? 'Odoslané aj Koncepty' : 'Odoslané, jeho text je v Konceptoch';
    return `Nie je isté, či sa mail ${name} odoslal. Pozri ${where}.`;
  }
  if (draft === null) {
    return `Mail ${name} sa neodoslal. Jeho koncept sa nedá s istotou určiť, pozri Koncepty.`;
  }
  return `Mail ${name} sa neodoslal, je v Konceptoch.`;
};

const restMessageOf = (sends: readonly ReturnedSend[]): string => {
  const count = String(sends.length);
  return sends.some(({ uncertain }) => uncertain)
    ? `Ďalšie maily, ktoré sa možno neodoslali: ${count}. Pozri Odoslané aj Koncepty.`
    : `Ďalšie neodoslané maily: ${count}. Pozri Koncepty.`;
};

const noticeOf = (send: ReturnedSend, drafts: readonly Draft[]): ReturnedNotice => {
  const draft = drafts.find(({ id }) => id === send.draftId) ?? null;
  return { key: send.id, message: messageOf(send, draft), draft, sends: [send] };
};

export const returnedNoticesOf = (
  returned: readonly ReturnedSend[],
  drafts: readonly Draft[],
): readonly ReturnedNotice[] => {
  const sends = returned.filter((send) => !isGone(send, drafts));
  if (sends.length <= SHOWN_AT_ONCE) {
    return sends.map((send) => noticeOf(send, drafts));
  }
  const single = sends.slice(1 - SHOWN_AT_ONCE);
  const rest = sends.slice(0, 1 - SHOWN_AT_ONCE);
  return [
    {
      key: 'rest',
      message: restMessageOf(rest),
      draft: null,
      sends: rest,
    },
    ...single.map((send) => noticeOf(send, drafts)),
  ];
};
