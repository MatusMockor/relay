import { isUncertainSend } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import type { DraftWriter } from '../../state/draft-writer';
import { writtenText } from '../../state/unsaved-text';
import { holdUnsavedWork } from '../../state/unsaved-work';
import {
  forgetReturned,
  nameReturnedDraft,
  rememberReturned,
  returnedSendOf,
} from './returned-sends';
import { loadReturned } from './returned-store';

export type SendOutcome = 'sent' | 'kept' | 'lost';
export type AnnounceStart = (messageIdHeader: string | null) => void;
export type SendMail = (announceStart: AnnounceStart) => Promise<unknown>;
export type ReportFailure = (error: unknown, started: boolean) => Promise<boolean>;

export interface SendAttempt {
  readonly deliver: (send: SendMail, report: ReportFailure) => Promise<SendOutcome>;
  readonly release: () => void;
  readonly forget: () => void;
}

export const createSendAttempt = (content: DraftContent, writer: DraftWriter): SendAttempt => {
  const returned = returnedSendOf(content, writer.current());
  let text = writtenText(content);
  let started = false;
  let uncertain = false;
  let delivery: Promise<SendOutcome> | null = null;
  const remember = () => {
    rememberReturned({ ...returned, draftId: writer.current(), uncertain });
  };
  const keep = async () => {
    remember();
    nameReturnedDraft(returned.id, await writer.save(content));
  };
  const release = holdUnsavedWork({
    id: returned.id,
    text: () => text,
    draftId: writer.current,
    save: async () => {
      if (delivery === null || (await delivery) === 'lost') {
        await keep();
      }
    },
  });
  const run = async (send: SendMail, report: ReportFailure): Promise<SendOutcome> => {
    text = { ...text, stage: 'sending' };
    try {
      await send((messageIdHeader) => {
        started = true;
        text = { ...text, messageIdHeader };
      });
      return 'sent';
    } catch (error) {
      uncertain = started && isUncertainSend(error);
      text = { ...text, stage: uncertain ? 'sending' : 'writing' };
      if (!(await report(error, started))) {
        return 'lost';
      }
      if (uncertain) {
        remember();
        loadReturned();
      }
      return 'kept';
    }
  };
  return {
    release,
    forget: () => {
      forgetReturned(new Set([returned.id]));
    },
    deliver: async (send, report) => {
      delivery = run(send, report);
      const outcome = await delivery;
      if (outcome !== 'lost') {
        release();
      }
      return outcome;
    },
  };
};
