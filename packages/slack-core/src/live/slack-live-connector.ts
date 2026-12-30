import {
  type ChatAccess,
  type ChatLiveEvent,
  type ChatLiveListener,
  type ChatLiveSession,
  ReauthorizationRequiredError,
} from '@relay/engine';
import { SLACK_REAUTHORIZE_MESSAGE } from '../api/slack-api-errors';
import { TokensRevokedEventSchema } from './live-event-schemas';
import { SlackLiveTranslator, type SlackLiveTranslatorDeps } from './slack-live-translator';
import type { SlackRawEvent } from './socket-frames';
import { type SocketModeDeps, SocketModeSession } from './socket-mode-session';

const revokes = (event: SlackRawEvent, memberId: string): boolean => {
  if (event.type === 'app_uninstalled') {
    return true;
  }
  const revoked = TokensRevokedEventSchema.safeParse(event);
  return (
    event.type === 'tokens_revoked' &&
    revoked.success &&
    revoked.data.tokens.oauth.includes(memberId)
  );
};

export class SlackLiveConnector {
  constructor(
    private readonly socket: SocketModeDeps,
    private readonly translation: SlackLiveTranslatorDeps,
  ) {}

  open(access: ChatAccess, listener: ChatLiveListener): Promise<ChatLiveSession> {
    const translator = new SlackLiveTranslator(this.translation, access);
    const identity = {
      tokens: access.credentials,
      memberId: access.selfMemberId,
      workspaceId: access.externalWorkspaceId,
    };
    return new Promise((resolve, reject) => {
      let connected = false;
      const emit = (event: ChatLiveEvent) => {
        if (session.closed) {
          return;
        }
        try {
          listener.onEvent(event);
        } catch {
          return;
        }
      };
      const deliver = async (raw: SlackRawEvent) => {
        if (revokes(raw, access.selfMemberId)) {
          session.close();
          listener.onClosed(new ReauthorizationRequiredError(SLACK_REAUTHORIZE_MESSAGE));
          return;
        }
        for (const event of await translator.translate(raw)) {
          emit(event);
        }
      };
      const session = new SocketModeSession(this.socket, identity, {
        onEvent: deliver,
        onGap: () => {
          emit({ type: 'resync' });
        },
        onConnected: () => {
          if (connected) {
            listener.onRestored?.();
            emit({ type: 'resync' });
            return;
          }
          connected = true;
          resolve({
            close: () => {
              session.close();
              return Promise.resolve();
            },
          });
        },
        onAttemptFailed: (error) => {
          if (connected) {
            listener.onInterrupted?.(error);
            return;
          }
          session.close();
          reject(error);
        },
        onFailed: (error) => {
          if (connected) {
            listener.onClosed(error);
            return;
          }
          reject(error);
        },
      });
      session.start();
    });
  }
}
