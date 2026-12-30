import type { ThreadId } from '@relay/shared';

export interface ChatExamplesProps {
  readonly threadId: ThreadId | null;
  readonly running: boolean;
  readonly onAsk: (question: string) => void;
  readonly onCreateTask: () => void;
}

const MAILBOX_EXAMPLES = ['Čo dnes vybaviť?', 'Zhrň neprečítané'];
const THREAD_EXAMPLES = ['Zhrň toto vlákno', 'Priprav odpoveď', 'Čo dnes vybaviť?'];

export function ChatExamples({ threadId, running, onAsk, onCreateTask }: ChatExamplesProps) {
  const examples = threadId === null ? MAILBOX_EXAMPLES : THREAD_EXAMPLES;
  return (
    <div className="chat-ex">
      {examples.map((example) => (
        <button
          key={example}
          type="button"
          className="chipb"
          title={example}
          onClick={() => {
            onAsk(example);
          }}
        >
          {example}
        </button>
      ))}
      {threadId === null ? null : (
        <button
          type="button"
          className="chipb"
          title="AI vytvorí úlohu z otvoreného vlákna, text v poli použije ako upresnenie"
          disabled={running}
          onClick={onCreateTask}
        >
          Vytvoriť úlohu
        </button>
      )}
    </div>
  );
}
