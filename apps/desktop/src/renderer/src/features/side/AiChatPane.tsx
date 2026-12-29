import { queryKeys, useThreadDetail, useUserSettings } from '@relay/client/react';
import { DEFAULT_MODEL_SELECTION } from '@relay/shared';
import { Icon } from '@relay/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useUiStore } from '../../state/ui-store';
import type { ModelChoice } from '../ai/model-choice/model-choice';
import { RUNNER_LABELS } from '../ai/model-choice/model-labels';
import { useMailActions } from '../mail/MailActionsProvider';
import { ChatComposer } from './chat-composer/ChatComposer';
import { clearCitations, removeCitation, setChatChoice, setChatDraft, useChat } from './chat-store';
import { ChatExamples } from './ChatExamples';
import { ChatTurnView } from './ChatTurnView';
import { AnswerCitations } from './citation/AnswerCitations';
import type { Citation } from './citation/citation';
import { CitationChips } from './citation/CitationChips';
import { clearHighlight, revealCitation } from './citation/reveal-citation';
import { SideQuestion } from './citation/SideQuestion';
import { useChatRuns } from './use-chat-runs';
import { useStickToEnd } from './use-stick-to-end';

export function AiChatPane() {
  const queryClient = useQueryClient();
  const { current } = useMailActions();
  const openThreadId = useUiStore((state) => state.openThreadId);
  const settings = useUserSettings();
  const { turns, queued, draft: question, citations, choice: override } = useChat();
  const log = useRef<HTMLDivElement>(null);
  const choice = override ?? settings.data?.ai.defaultModel ?? DEFAULT_MODEL_SELECTION;
  const thread = current?.kind === 'thread' ? current.thread : null;
  const threadId = openThreadId ?? thread?.id ?? null;
  const openDetail = useThreadDetail(openThreadId);
  const subject = openThreadId === null ? thread?.subject : openDetail.data?.thread.subject;
  const options = { override, runnerLabel: RUNNER_LABELS[choice.runner], threadId };
  const runs = useChatRuns(options);
  const changeChoice = (next: ModelChoice) => {
    setChatChoice(next);
    if (next.runner !== choice.runner) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.runners() });
    }
  };
  const submit = (text: string) => {
    if (runs.ask(text)) {
      setChatDraft('');
    }
  };
  const submitDraft = () => {
    if (runs.ask(question, citations)) {
      setChatDraft('');
      clearCitations();
    }
  };
  const createTask = () => {
    if (runs.createTask(question)) {
      setChatDraft('');
    }
  };
  const reveal = useCallback((citation: Citation) => {
    if (log.current !== null) {
      revealCitation(log.current, citation);
    }
  }, []);
  useEffect(() => {
    if (queued !== null) {
      submit(queued);
    }
  });
  useStickToEnd(log, turns);
  useEffect(() => clearHighlight, []);
  return (
    <div className="spane chatpane" role="tabpanel" aria-label="AI">
      <div className="chat-ctx">
        <span
          className="ctx"
          role="group"
          title={threadId === null ? undefined : subject}
          aria-label={`Kontext: ${threadId === null ? 'celá schránka' : (subject ?? 'vlákno')}`}
        >
          <Icon name="inbox" size={13} />
          <b>{threadId === null ? 'Celá schránka' : (subject ?? 'Vlákno')}</b>
        </span>
      </div>
      <div className="chat-log" ref={log}>
        <div className="chat-day">Dnes</div>
        {turns.length === 0 ? (
          <p className="chat-empty">
            Spýtaj sa na čokoľvek z pošty. AI vidí len to, čo jej dovolíš, a nikdy nič neodošle bez
            tvojho potvrdenia.
          </p>
        ) : null}
        {turns.map((turn) => (
          <ChatTurnView key={turn.id} turn={turn} onReveal={reveal} />
        ))}
      </div>
      <AnswerCitations log={log} />
      <SideQuestion options={options} onReveal={reveal} />
      <ChatExamples
        threadId={threadId}
        running={runs.running}
        onAsk={submit}
        onCreateTask={createTask}
      />
      <CitationChips
        citations={citations}
        onReveal={reveal}
        onRemove={(citation) => {
          removeCitation(citation);
          document.getElementById('chat-q')?.focus();
        }}
      />
      <ChatComposer
        question={question}
        running={runs.running}
        choice={choice}
        onQuestion={setChatDraft}
        onSubmit={submitDraft}
        onChoice={changeChoice}
      />
    </div>
  );
}
