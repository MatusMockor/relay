import type { AgentWorkProblem, AgentWorkSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { openSourceSetup } from '../connect/source-connection';
import { problemTitle } from './live/work-problem';

export interface WorkTroubleProps {
  readonly problem: AgentWorkProblem;
  readonly source: AgentWorkSourceKind;
  readonly onRetry: () => void;
}

const KEPT: Readonly<Partial<Record<AgentWorkProblem['code'], string>>> = {
  offline: 'Vidíš posledný známy stav.',
  signInRequired: 'Napísaný text ostáva tu.',
};

export function ProblemAction({ problem, source, onRetry }: WorkTroubleProps) {
  if (problem.code === 'offline' || problem.code === 'notFound') {
    return <Button onClick={onRetry}>Skúsiť znova</Button>;
  }
  return (
    <Button
      variant="primary"
      onClick={() => {
        openSourceSetup(source);
      }}
    >
      {problem.code === 'signInRequired' ? 'Prihlásiť' : 'Pripojiť'}
    </Button>
  );
}

export function WorkTrouble(props: WorkTroubleProps) {
  const { problem, source } = props;
  return (
    <div className="cm-status aw-trouble" role="status">
      <p>
        <b>{problemTitle(problem, source)}.</b> {problem.message} {KEPT[problem.code]}
      </p>
      <ProblemAction {...props} />
    </div>
  );
}
