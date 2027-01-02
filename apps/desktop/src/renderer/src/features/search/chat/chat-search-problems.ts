import { describeError, MailClientError } from '@relay/client';
import type { ProviderChatSearch } from '@relay/client/react';
import type { ChatConnection, ChatConnectionId } from '@relay/shared';
import type { SearchProblem } from '../ProblemNote';

export interface ChatSearchProblem extends SearchProblem {
  readonly connectionId: ChatConnectionId;
}

export const CHAT_OFFLINE_NOTE = 'Slack je odpojený, hľadám len v uložených správach.';
export const CHAT_LIMITED_NOTE = 'Slack teraz obmedzuje hľadanie. Skús to o chvíľu znova.';
export const CHAT_INCOMPLETE_NOTE =
  'Slack našiel priveľa správ, staršie tu môžu chýbať. Skús presnejšie slová.';

const failureText = (error: Error): string =>
  error instanceof MailClientError && error.code === 'rate_limited'
    ? CHAT_LIMITED_NOTE
    : `Slack staršie správy neprehľadal. ${describeError(error)}`;

const problemOf = (
  { id, status, lastError }: ChatConnection,
  search: ProviderChatSearch | undefined,
  online: boolean,
): ChatSearchProblem | null => {
  if (status === 'error') {
    const reason = lastError === null ? '' : ` ${lastError}`;
    return {
      connectionId: id,
      text: `Slack nie je pripojený, hľadám len v uložených správach.${reason}`,
      retry: null,
    };
  }
  if (!online || status === 'connecting') {
    return { connectionId: id, text: CHAT_OFFLINE_NOTE, retry: null };
  }
  if (search === undefined || search.pending) {
    return null;
  }
  if (search.error !== null) {
    return { connectionId: id, text: failureText(search.error), retry: search.retry };
  }
  return search.incomplete ? { connectionId: id, text: CHAT_INCOMPLETE_NOTE, retry: null } : null;
};

export const problemsOf = (
  connections: readonly ChatConnection[],
  searches: readonly ProviderChatSearch[],
  online: boolean,
): readonly ChatSearchProblem[] => {
  const named = connections.length > 1;
  const problems = connections.flatMap((connection) => {
    const search = searches.find(({ connectionId }) => connectionId === connection.id);
    const problem = problemOf(connection, search, online);
    return problem === null ? [] : [{ problem, name: connection.workspaceName }];
  });
  const [first] = problems;
  const shared =
    first !== undefined &&
    problems.length === connections.length &&
    problems.every(({ problem }) => problem.text === first.problem.text && problem.retry === null);
  if (shared) {
    return [first.problem];
  }
  return problems.map(({ problem, name }) =>
    named ? { ...problem, text: `${name}: ${problem.text}` } : problem,
  );
};
