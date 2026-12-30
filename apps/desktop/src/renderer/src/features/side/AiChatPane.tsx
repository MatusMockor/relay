import { queryKeys, useUserSettings } from '@relay/client/react';
import { DEFAULT_MODEL_SELECTION } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import type { ModelChoice } from '../ai/model-choice/model-choice';
import { RUNNER_LABELS } from '../ai/model-choice/model-labels';
import { useAiModels } from '../ai/model-choice/use-ai-models';
import { ChatComposer } from './chat-composer/ChatComposer';
import {
  clearCitations,
  removeCitation,
  setChatChoice,
  setChatDraft,
  useChat,
  useConversation,
} from './chat-store';
import { ChatExamples } from './ChatExamples';
import { ChatHeader } from './ChatHeader';
import { ChatLog } from './ChatLog';
import type { AnswerCitation } from './citation/citation';
import { CitationChips } from './citation/CitationChips';
import { revealCitation } from './citation/reveal-citation';
import { SideQuestion } from './citation/SideQuestion';
import { useChatContext } from './use-chat-context';
import { useChatRuns } from './use-chat-runs';
import { useTurnRunner } from './use-turn-runner';

export function AiChatPane() {
  const queryClient = useQueryClient();
  const settings = useUserSettings();
  const catalog = useAiModels();
  const context = useChatContext();
  const { key, threadId } = context;
  const { draft, citations, aside, queued } = useConversation(key);
  const override = useChat((state) => state.choice);
  const log = useRef<HTMLDivElement>(null);
  const choice = override ?? settings.data?.ai.defaultModel ?? DEFAULT_MODEL_SELECTION;
  const runner = useTurnRunner({ catalog, override, runnerLabel: RUNNER_LABELS[choice.runner] });
  const runs = useChatRuns(context, runner.run);
  const changeChoice = (next: ModelChoice) => {
    setChatChoice(next);
    if (next.runner !== choice.runner) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.runners() });
    }
  };
  const submitText = (text: string) => {
    if (runs.ask(text)) {
      setChatDraft(key, '');
    }
  };
  const submitDraft = () => {
    if (runs.ask(draft, citations)) {
      setChatDraft(key, '');
      clearCitations(key);
    }
  };
  const createTask = () => {
    if (runs.createTask(draft)) {
      setChatDraft(key, '');
    }
  };
  const reveal = useCallback((citation: AnswerCitation) => {
    if (log.current !== null) {
      revealCitation(log.current, citation);
    }
  }, []);
  useEffect(() => {
    if (queued !== null) {
      submitText(queued);
    }
  });
  return (
    <div className="spane chatpane" role="tabpanel" aria-label="AI">
      <ChatHeader context={context} />
      <ChatLog key={key} log={log} contextKey={key} onReveal={reveal} onRetry={runner.retry} />
      {aside === null ? null : (
        <SideQuestion context={context} aside={aside} runner={runner} onReveal={reveal} />
      )}
      <ChatExamples
        threadId={threadId}
        running={runs.running}
        onAsk={submitText}
        onCreateTask={createTask}
      />
      <CitationChips
        citations={citations}
        onReveal={reveal}
        onRemove={(citation) => {
          removeCitation(key, citation);
          document.getElementById('chat-q')?.focus();
        }}
      />
      <ChatComposer
        question={draft}
        running={runs.running}
        catalog={catalog}
        choice={choice}
        onQuestion={(text) => {
          setChatDraft(key, text);
        }}
        onSubmit={submitDraft}
        onChoice={changeChoice}
      />
    </div>
  );
}
