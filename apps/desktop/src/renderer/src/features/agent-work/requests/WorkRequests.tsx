import type { AgentWorkRequest } from '@relay/shared';
import { useEffect } from 'react';
import { PressGuardContext, usePressGuard } from '../press/press-guard';
import { SettledPresses } from '../press/SettledPresses';
import { useOpenedWork } from '../work-context';
import { ConfirmationRequest } from './ConfirmationRequest';
import { goneUnsettled, keepDecisionsOn, useDecisions } from './decision-store';
import { ElsewhereRequest } from './ElsewhereRequest';
import { GoneDecision } from './GoneDecision';
import { PermissionRequest } from './PermissionRequest';
import { QuestionRequest } from './QuestionRequest';
import { ReviewRequest } from './ReviewRequest';

interface OneRequestProps {
  readonly request: AgentWorkRequest;
  readonly blocked: boolean;
}

function OneRequest({ request, blocked }: OneRequestProps) {
  switch (request.kind) {
    case 'review':
      return <ReviewRequest request={request} blocked={blocked} />;
    case 'permission':
      return <PermissionRequest request={request} blocked={blocked} />;
    case 'question':
      return <QuestionRequest request={request} blocked={blocked} />;
    case 'confirmation':
      return <ConfirmationRequest request={request} blocked={blocked} />;
    case 'elsewhere':
      return <ElsewhereRequest request={request} blocked={blocked} />;
  }
}

export interface WorkRequestsProps {
  readonly requests: readonly AgentWorkRequest[];
  readonly blocked: boolean;
}

export function WorkRequests({ requests, blocked }: WorkRequestsProps) {
  const { work } = useOpenedWork();
  const outer = usePressGuard();
  const gone = goneUnsettled(
    useDecisions(work),
    requests.map(({ id }) => id),
  );
  useEffect(() => {
    keepDecisionsOn(
      work,
      requests.map(({ id }) => id),
    );
  }, [requests, work]);
  return (
    <SettledPresses mark={requests.map(({ id }) => id).join('\n')} arrived={false}>
      {requests.length + gone.length === 0 ? null : (
        <div className="aw-bars" role="region" aria-label="Čaká na teba">
          {requests.map((request) => (
            <OneRequest key={request.id} request={request} blocked={blocked} />
          ))}
          <PressGuardContext value={outer}>
            {gone.map(({ requestId, state }) => (
              <GoneDecision key={requestId} requestId={requestId} state={state} />
            ))}
          </PressGuardContext>
        </div>
      )}
    </SettledPresses>
  );
}
