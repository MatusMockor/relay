import { describeError } from '@relay/client';
import { prepareMail, useMailPalette } from '@relay/client/mail-html';
import { useMessageBody } from '@relay/client/react';
import { hasMessageBody, isBodyLocal, type Message, type MessageBodyResult } from '@relay/shared';
import { useMemo } from 'react';
import { HtmlMail } from './HtmlMail';
import { MAIL_PALETTE_TOKENS } from './mail-palette-tokens';
import { PlainTextMail } from './PlainTextMail';

const OFFLINE_NOTICE = 'Táto správa nie je uložená offline. Zobrazí sa, keď budeš online.';
const GONE_NOTICE = 'Správu sa nepodarilo načítať zo servera.';
const FAILED_NOTICE = 'Formátovanú správu sa nepodarilo bezpečne zobraziť.';
const EMPTY_NOTICE = 'Táto správa nemá žiadny text.';
const TOO_LARGE_NOTICE = 'Správa je príliš veľká na zobrazenie.';
const LOADING_NOTICE = 'Načítavam správu…';

interface BodyProps {
  readonly message: Message;
  readonly textBody: string | null;
  readonly htmlBody: string | null;
}

const isBlank = (text: string | null): boolean => (text ?? '').trim() === '';

function Notice({ text, onRetry }: { readonly text: string; readonly onRetry?: () => void }) {
  return (
    <div className="m-note">
      <p role="status">{text}</p>
      {onRetry === undefined ? null : (
        <button type="button" className="m-text-button" onClick={onRetry}>
          Skúsiť znova
        </button>
      )}
    </div>
  );
}

function Body({ message, textBody, htmlBody }: BodyProps) {
  const palette = useMailPalette(MAIL_PALETTE_TOKENS);
  const mail = useMemo(() => prepareMail(htmlBody, palette), [htmlBody, palette]);
  if (mail.status === 'ready') {
    return <HtmlMail mail={mail} title={`Obsah správy: ${message.subject}`} />;
  }
  const failed = mail.status === 'failed';
  const text = [textBody, message.snippet].find((candidate) => !isBlank(candidate)) ?? null;
  return (
    <>
      {text === null ? null : <PlainTextMail text={text} />}
      {failed || text === null ? <Notice text={failed ? FAILED_NOTICE : EMPTY_NOTICE} /> : null}
    </>
  );
}

type MissingBodyStatus = Exclude<MessageBodyResult['status'], 'local' | 'ok'>;

const MISSING_BODY_NOTICES: Record<MissingBodyStatus, string> = {
  offline: OFFLINE_NOTICE,
  gone: GONE_NOTICE,
  too_large: TOO_LARGE_NOTICE,
};

const noticeOf = (status: MissingBodyStatus | undefined, error: unknown): string => {
  if (status === undefined) {
    return error === null ? LOADING_NOTICE : describeError(error);
  }
  return MISSING_BODY_NOTICES[status];
};

function RemoteBody({ message }: { readonly message: Message }) {
  const { data, error, refetch } = useMessageBody(message);
  if (data !== undefined && hasMessageBody(data)) {
    return <Body message={message} textBody={data.textBody} htmlBody={data.htmlBody} />;
  }
  const retry = () => {
    void refetch();
  };
  return (
    <div aria-busy={data === undefined && error === null}>
      {isBlank(message.snippet) ? null : <PlainTextMail text={message.snippet} />}
      <Notice
        text={noticeOf(data?.status, error)}
        onRetry={data === undefined && error !== null ? retry : undefined}
      />
    </div>
  );
}

export function MessageContent({ message }: { readonly message: Message }) {
  if (!isBodyLocal(message)) {
    return <RemoteBody message={message} />;
  }
  return <Body message={message} textBody={message.textBody} htmlBody={message.htmlBody} />;
}
