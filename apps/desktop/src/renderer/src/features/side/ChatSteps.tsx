import type { ChatTurn } from './chat-store';
import { finishedStepLabel } from './step-labels';

export function ChatSteps({ turn }: { readonly turn: ChatTurn }) {
  return (
    <div className="steps">
      {turn.steps.map((step, index) => {
        const running = turn.status === 'running' && index === turn.steps.length - 1;
        return (
          <div key={index} className={running ? 'run' : undefined}>
            {running ? step : finishedStepLabel(step, turn.status)}
          </div>
        );
      })}
    </div>
  );
}
