import type { AgentWorkDecision, AgentWorkWrite } from '@relay/shared/domain';
import { AgentWorkError, unsupportedWork } from '../../work/agent-work-error';
import type { AgentWorkDecisionOf } from '../../work/agent-work-source';
import type { HermesSessionWriter, WriteSession } from './hermes-session-writer';
import { HermesRefusal } from './hermes-work-errors';
import { HermesLockReplySchema, HermesPromptReplySchema } from './hermes-work-schemas';
import { type HermesOpenRequest, type QuestionShape, RequestBook } from './request-book';
import { UnconfirmedWrites } from './write-outcome';

const UNCERTAIN = 'Hermes nepotvrdil tvoje rozhodnutie. Skontroluj, či ešte čaká.';
const PERMISSIONS = { allowOnce: 'once', deny: 'deny' } as const;

const notWaiting = (): HermesRefusal => new HermesRefusal('not_waiting');

const permissionOf = ({ kind }: AgentWorkDecision): 'once' | 'deny' => {
  if (kind === 'allowOnce' || kind === 'deny') {
    return PERMISSIONS[kind];
  }
  throw unsupportedWork();
};

const answerOf = (question: QuestionShape, decision: AgentWorkDecision): string => {
  if (decision.kind !== 'answer') {
    throw unsupportedWork();
  }
  const text = decision.text?.trim() ? decision.text : '';
  const picked = decision.optionIds.map((id) => question.choices[Number(id)] ?? '');
  const answers = [...picked, text].filter((answer) => answer !== '');
  const [only] = answers;
  if (only === undefined || picked.includes('')) {
    throw new AgentWorkError('refused', 'Vyber možnosť alebo napíš odpoveď.');
  }
  if (question.isMulti) {
    return JSON.stringify(answers);
  }
  if (answers.length > 1) {
    throw new AgentWorkError('refused', 'Na túto otázku sa dá odpovedať iba raz.');
  }
  return only;
};

export class HermesDecisions {
  private readonly unconfirmed = new UnconfirmedWrites();

  constructor(private readonly writer: HermesSessionWriter) {}

  decide(
    { ref, requestId, decision, requestKey }: AgentWorkDecisionOf<'hermes'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<null>> {
    return this.writer.attached(ref, signal, async (session) => {
      const request = RequestBook.of(session.snapshot)
        .open()
        .find(({ view }) => view.id === requestId);
      if (request === undefined) {
        if (this.unconfirmed.has(requestKey)) {
          return { status: 'done', value: null };
        }
        throw notWaiting();
      }
      const respond = this.responseTo(request, decision, session, ref.profile);
      return this.unconfirmed.confirm(requestKey, respond, UNCERTAIN);
    });
  }

  private responseTo(
    request: HermesOpenRequest,
    decision: AgentWorkDecision,
    { socket, snapshot }: WriteSession,
    profile: string,
  ): () => Promise<null> {
    if (request.kind === 'elsewhere') {
      throw unsupportedWork();
    }
    if (request.kind === 'ask') {
      const answer = answerOf(request.question, decision);
      const { askId: request_id, questionId: question_id } = request;
      return async () => {
        const { status } = await socket.call(
          'clarify.lock',
          { request_id, question_id, answer, profile },
          HermesLockReplySchema,
        );
        if (status === 'expired') {
          throw notWaiting();
        }
        return null;
      };
    }
    const { prompt_id, execution_generation } = request.prompt;
    const address = { session_id: snapshot.session_id, profile, execution_generation, prompt_id };
    const [method, response] =
      request.kind === 'approval'
        ? (['approval.respond', { choice: permissionOf(decision) }] as const)
        : (['clarify.respond', { answer: answerOf(request.question, decision) }] as const);
    return async () => {
      const { status } = await socket.call(
        method,
        { ...address, ...response },
        HermesPromptReplySchema,
      );
      if (status === 'already_resolved') {
        throw notWaiting();
      }
      return null;
    };
  }
}
