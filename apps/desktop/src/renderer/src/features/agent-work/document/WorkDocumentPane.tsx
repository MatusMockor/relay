import { describeError } from '@relay/client';
import { agentWorkKeyOf } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { setUi } from '../../../state/ui-store';
import { dayAndTime } from '../../agents/run-time';
import { MessengerLoading, MessengerState } from '../../messenger/MessengerState';
import { Markdown } from '../markdown/Markdown';
import { SOURCE_WORDS } from '../source-words';
import { useOpenedWork } from '../work-context';

const close = (): void => {
  setUi({ workDocument: null });
};

const useDocument = (documentKey: string) => {
  const { work, client } = useOpenedWork();
  return useQuery({
    queryKey: ['agent-work', 'document', agentWorkKeyOf(work), documentKey],
    queryFn: () => client.document(work, documentKey),
    staleTime: 0,
    gcTime: 0,
    networkMode: 'always',
    retry: false,
  });
};

export function WorkDocumentPane({ documentKey }: { readonly documentKey: string }) {
  const { work } = useOpenedWork();
  const now = useAppContext().now?.() ?? new Date();
  const pane = useRef<HTMLElement>(null);
  const { data, error, refetch } = useDocument(documentKey);
  useEffect(() => {
    const opener = document.activeElement;
    pane.current?.focus();
    return () => {
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body && opener instanceof HTMLElement) {
          opener.focus({ preventScroll: true });
        }
      });
    };
  }, []);
  const body = (): ReactNode => {
    if (data !== undefined) {
      return (
        <div className="aw-page-in">
          <Markdown text={data.markdown} />
        </div>
      );
    }
    return error === null ? (
      <MessengerLoading label="Načítavam dokument…" />
    ) : (
      <MessengerState
        failed
        title="Dokument sa nenačítal"
        text={describeError(error)}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  };
  return (
    <section ref={pane} className="aw-page" tabIndex={-1} aria-label={data?.title ?? 'Dokument'}>
      <header className="cm-head">
        <Button onClick={close}>
          <Icon name="arrowLeft" size={14} />
          {SOURCE_WORDS[work.source].back}
        </Button>
        <h2 title={data?.title}>{data?.title ?? 'Dokument'}</h2>
        {data === undefined || data.at === null ? null : (
          <p className="cm-topic">{dayAndTime(data.at, now)}</p>
        )}
      </header>
      <div className="aw-page-b">{body()}</div>
    </section>
  );
}
