import { describeError } from '@relay/client';
import { agentWorkKeyOf } from '@relay/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { dayAndTime } from '../../agents/run-time';
import { MessengerLoading, MessengerState } from '../../messenger/MessengerState';
import { useSourceKeyOf } from '../live/work-store';
import { Markdown } from '../markdown/Markdown';
import { useOpenedWork } from '../work-context';
import { ASSIGNMENT_DOCUMENT } from './assignment-key';
import { AssignmentPane } from './AssignmentPane';
import { WorkPage } from './WorkPage';

interface DocumentProps {
  readonly documentKey: string;
}

const useDocument = (documentKey: string) => {
  const { work, client } = useOpenedWork();
  const sourceKey = useSourceKeyOf(work);
  return useQuery({
    queryKey: ['agent-work', 'document', sourceKey, agentWorkKeyOf(work), documentKey],
    queryFn: () => client.document(work, documentKey),
    staleTime: 0,
    gcTime: 0,
    networkMode: 'always',
    retry: false,
  });
};

function SourceDocument({ documentKey }: DocumentProps) {
  const now = useAppContext().now?.() ?? new Date();
  const { data, error, refetch } = useDocument(documentKey);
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
  const at = data?.at ?? null;
  return (
    <WorkPage title={data?.title ?? 'Dokument'} moment={at === null ? null : dayAndTime(at, now)}>
      {body()}
    </WorkPage>
  );
}

export function WorkDocumentPane({ documentKey }: DocumentProps) {
  return documentKey === ASSIGNMENT_DOCUMENT ? (
    <AssignmentPane />
  ) : (
    <SourceDocument documentKey={documentKey} />
  );
}
