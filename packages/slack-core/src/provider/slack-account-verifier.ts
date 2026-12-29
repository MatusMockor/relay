import {
  type ChatAccount,
  ForbiddenError,
  NotFoundError,
  ProviderError,
  ReauthorizationRequiredError,
  ValidationError,
} from '@relay/engine';
import {
  type ChatCredentials,
  ChatCredentialsSchema,
  slackConnectionId,
} from '@relay/shared/domain';
import { SLACK_INVALID_MESSAGE } from '../api/slack-api-errors';
import type { SlackAuth } from '../api/slack-schemas';
import type { SlackWebClient } from '../api/slack-web-client';
import { toDirectoryMember } from '../directory/member-mapper';
import { httpUrlOrNull } from '../text/http-url';

const MAX_NAME_LENGTH = 255;
const WRITE_SCOPE = 'chat:write';
const INVALID_CREDENTIALS_MESSAGE = 'Zadaj používateľský token (xoxp-) a token aplikácie (xapp-).';

export const canWriteWith = (scopes: readonly string[]): boolean => scopes.includes(WRITE_SCOPE);

const isOptionalFailure = (error: unknown): boolean =>
  error instanceof NotFoundError ||
  (error instanceof ForbiddenError && !(error instanceof ReauthorizationRequiredError));

export class SlackAccountVerifier {
  constructor(private readonly api: SlackWebClient) {}

  async verify(input: ChatCredentials): Promise<ChatAccount> {
    const parsed = ChatCredentialsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(INVALID_CREDENTIALS_MESSAGE);
    }
    const credentials = parsed.data;
    const { data: auth, scopes } = await this.api.callWithScopes(credentials, 'auth.test');
    const workspaceUrl = httpUrlOrNull(auth.url);
    if (workspaceUrl === null) {
      throw new ProviderError(SLACK_INVALID_MESSAGE);
    }
    await this.api.call(credentials, 'apps.connections.open');
    const [workspaceIconUrl, selfName] = await Promise.all([
      this.icon(credentials),
      this.selfName(credentials, auth),
    ]);
    return {
      connectionId: slackConnectionId(auth.team_id, auth.user_id),
      externalWorkspaceId: auth.team_id,
      workspaceName: auth.team.slice(0, MAX_NAME_LENGTH),
      workspaceUrl,
      workspaceIconUrl,
      selfMemberId: auth.user_id,
      selfName: selfName.slice(0, MAX_NAME_LENGTH),
      canWrite: canWriteWith(scopes),
    };
  }

  private async icon(credentials: ChatCredentials): Promise<string | null> {
    return await this.optional(null, async () => {
      const { team } = await this.api.call(credentials, 'team.info');
      return httpUrlOrNull(team.icon?.image_132 ?? team.icon?.image_88);
    });
  }

  private async selfName(credentials: ChatCredentials, auth: SlackAuth): Promise<string> {
    return await this.optional(auth.user, async () => {
      const { user } = await this.api.call(credentials, 'users.info', { user: auth.user_id });
      return toDirectoryMember(user).displayName;
    });
  }

  private async optional<Value>(fallback: Value, load: () => Promise<Value>): Promise<Value> {
    try {
      return await load();
    } catch (error) {
      if (!isOptionalFailure(error)) {
        throw error;
      }
      return fallback;
    }
  }
}
