import type { HermesConversationStub, StubPayload } from './hermes-conversation-stub';
import { refuse, type StubAnswer } from './hermes-gateway-stub';

export const respondToRequest = (
  conversations: readonly HermesConversationStub[],
  method: string,
  params: StubPayload,
): StubAnswer => {
  if (method === 'clarify.lock') {
    return lock(conversations, params);
  }
  const [conversation] = conversations;
  if (conversation === undefined || params.execution_generation !== conversation.generation) {
    return refuse('stale_generation');
  }
  conversation.answers.push({ method, ...params });
  const isSettled = conversation.settle(String(params.prompt_id));
  return {
    result: {
      status: isSettled ? 'resolved' : 'already_resolved',
      prompt_id: params.prompt_id,
    },
  };
};

const lock = (
  conversations: readonly HermesConversationStub[],
  params: StubPayload,
): StubAnswer => {
  const conversation = conversations.find(({ asks }) =>
    asks.some(({ id }) => id === params.request_id),
  );
  const ask = conversation?.asks.find(({ id }) => id === params.request_id);
  if (conversation === undefined || ask === undefined) {
    return { result: { status: 'expired' } };
  }
  conversation.answers.push({ method: 'clarify.lock', ...params });
  const asked = ask.params as { questions: { qid: string }[]; answers?: StubPayload };
  asked.answers = { ...asked.answers, [String(params.question_id)]: params.answer };
  const remaining = asked.questions
    .map(({ qid }) => qid)
    .filter((qid) => !Object.hasOwn(asked.answers ?? {}, qid));
  if (remaining.length === 0) {
    conversation.withdraw(String(params.request_id), 'resolved');
  }
  return { result: { status: 'ok', remaining } };
};
