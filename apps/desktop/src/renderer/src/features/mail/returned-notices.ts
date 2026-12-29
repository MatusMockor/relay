import type { Draft } from '@relay/shared';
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

const mailOf = (subject: string): string =>
  `Mail „${subject === '' ? '(bez predmetu)' : subject}“ sa neodoslal`;

const noticeOf = (send: ReturnedSend, drafts: readonly Draft[]): ReturnedNotice => {
  const draft = drafts.find(({ id }) => id === send.draftId) ?? null;
  if (draft === null) {
    return {
      key: send.id,
      message: `${mailOf(send.subject)}. Jeho koncept sa nedá s istotou určiť, pozri Koncepty.`,
      draft,
      sends: [send],
    };
  }
  return {
    key: send.id,
    message: `${mailOf(draft.subject)}, je v Konceptoch.`,
    draft,
    sends: [send],
  };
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
      message: `Ďalšie neodoslané maily: ${String(rest.length)}. Pozri Koncepty.`,
      draft: null,
      sends: rest,
    },
    ...single.map((send) => noticeOf(send, drafts)),
  ];
};
