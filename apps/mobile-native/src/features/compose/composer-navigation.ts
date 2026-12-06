import type { OutgoingMail } from '@relay/client/mobile';
import { type NavigationAction, StackActions } from '@react-navigation/native';
import { z } from 'zod';
import { DEFAULT_THREAD_ORIGIN } from '../../navigation/routes';

interface StackRoute {
  readonly name: string;
  readonly params?: object;
}

export interface ComposerNavigation {
  readonly dispatch: (action: NavigationAction) => void;
  readonly getState: () => { readonly routes: readonly StackRoute[] } | undefined;
}

const COMPOSED_MAIL = 'relayComposedMail';

const ThreadOriginSchema = z.enum(['mail', 'tasks', 'search']).catch(DEFAULT_THREAD_ORIGIN);

const ThreadParamsSchema = z.object({ threadId: z.string() });

const isThreadRoute = (route: StackRoute | undefined, threadId: string): boolean =>
  route?.name === 'Thread' &&
  ThreadParamsSchema.safeParse(route.params).data?.threadId === threadId;

const screensToClose = (navigation: ComposerNavigation, mail: OutgoingMail): number => {
  const routes = navigation.getState()?.routes ?? [];
  if (mail.thread === null || !isThreadRoute(routes.at(-2), mail.thread.threadId)) {
    return 1;
  }
  return 2;
};

const ComposeParamsSchema = z.object({ sessionId: z.string() });

export const isComposerOnTop = (navigation: ComposerNavigation, sessionId: string): boolean => {
  const top = navigation.getState()?.routes.at(-1);
  return (
    top?.name === 'Compose' &&
    ComposeParamsSchema.safeParse(top.params).data?.sessionId === sessionId
  );
};

export const isComposedMailClose = (action: NavigationAction): boolean =>
  COMPOSED_MAIL in action && action[COMPOSED_MAIL] === true;

export const closeComposedMail = (navigation: ComposerNavigation, mail: OutgoingMail): void => {
  const action: NavigationAction & { readonly [COMPOSED_MAIL]: true } = {
    ...StackActions.pop(screensToClose(navigation, mail)),
    [COMPOSED_MAIL]: true,
  };
  navigation.dispatch(action);
};

export const reopenComposedMail = (
  navigation: ComposerNavigation,
  mail: OutgoingMail,
  sessionId: string,
): void => {
  if (mail.thread !== null) {
    navigation.dispatch(
      StackActions.push('Thread', {
        threadId: mail.thread.threadId,
        origin: ThreadOriginSchema.parse(mail.thread.origin),
      }),
    );
  }
  navigation.dispatch(StackActions.push('Compose', { sessionId }));
};
