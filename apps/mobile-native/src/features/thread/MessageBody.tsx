import { describeError } from '@relay/client';
import type { MailPageResult } from '@relay/mobile-core';
import type { Message } from '@relay/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { BodyNotice } from './BodyNotice';
import { HtmlMailView } from './HtmlMailView';
import { PlainTextBody } from './PlainTextBody';
import { RemoteImagesNotice } from './RemoteImagesNotice';
import { useMailPage } from './use-mail-page';

const OFFLINE_NOTICE = 'Táto správa nie je uložená offline. Zobrazí sa, keď budeš online.';
const GONE_NOTICE = 'Správu sa nepodarilo načítať zo servera.';
const FAILED_NOTICE = 'Formátovanú správu sa nepodarilo bezpečne zobraziť.';
const EMPTY_NOTICE = 'Táto správa nemá žiadny text.';
const TOO_LARGE_NOTICE = 'Správa je príliš veľká na zobrazenie v telefóne.';
const LOADING_NOTICE = 'Načítavam správu...';

type TextResult = Extract<MailPageResult, { readonly status: 'empty' | 'failed' }>;

const isBlank = (text: string | null): boolean => (text ?? '').trim() === '';

interface SnippetNoticeProps {
  readonly snippet: string;
  readonly notice: string;
  readonly onRetry?: () => void;
}

function SnippetNotice({ snippet, notice, onRetry }: SnippetNoticeProps) {
  return (
    <View>
      {isBlank(snippet) ? null : <PlainTextBody text={snippet} />}
      <BodyNotice text={notice} onRetry={onRetry} />
    </View>
  );
}

function TextFallback({
  message,
  result,
}: {
  readonly message: Message;
  readonly result: TextResult;
}) {
  const text = [result.textBody, message.snippet].find((candidate) => !isBlank(candidate)) ?? null;
  const failed = result.status === 'failed';
  return (
    <View>
      {text === null ? null : <PlainTextBody text={text} />}
      {failed || text === null ? <BodyNotice text={failed ? FAILED_NOTICE : EMPTY_NOTICE} /> : null}
    </View>
  );
}

export function MessageBody({ message }: { readonly message: Message }) {
  const [allowRemote, setAllowRemote] = useState(false);
  const { data, error, refetch } = useMailPage(message, allowRemote);
  if (data === undefined && error !== null) {
    return <BodyNotice text={describeError(error)} onRetry={() => void refetch()} />;
  }
  if (data === undefined) {
    return <BodyNotice text={LOADING_NOTICE} busy />;
  }
  if (data.status === 'ready') {
    return (
      <View>
        {data.remote && !allowRemote ? (
          <RemoteImagesNotice
            onShow={() => {
              setAllowRemote(true);
            }}
          />
        ) : null}
        <HtmlMailView page={data.page} />
      </View>
    );
  }
  if (data.status === 'too_large') {
    return <SnippetNotice snippet={message.snippet} notice={TOO_LARGE_NOTICE} />;
  }
  if (data.status === 'offline' || data.status === 'gone') {
    return (
      <SnippetNotice
        snippet={message.snippet}
        notice={data.status === 'offline' ? OFFLINE_NOTICE : GONE_NOTICE}
        onRetry={() => void refetch()}
      />
    );
  }
  return <TextFallback message={message} result={data} />;
}
