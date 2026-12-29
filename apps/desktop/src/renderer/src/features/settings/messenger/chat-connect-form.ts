import { type ConnectChatInput, ConnectChatInputSchema } from '@relay/shared';

export type TokenField = 'userToken' | 'appToken';

export type TokenValues = Readonly<Record<TokenField, string>>;

export type TokenErrors = Partial<TokenValues>;

export type ChatConnectResult =
  | { readonly ok: true; readonly input: ConnectChatInput }
  | { readonly ok: false; readonly errors: TokenErrors };

export const EMPTY_TOKENS: TokenValues = { userToken: '', appToken: '' };

const MESSAGES: TokenValues = {
  userToken: 'Používateľský token musí začínať na xoxp-',
  appToken: 'Token aplikácie musí začínať na xapp-',
};

const TOKEN_FIELDS: readonly TokenField[] = ['userToken', 'appToken'];

export const parseChatConnectForm = (values: TokenValues): ChatConnectResult => {
  const parsed = ConnectChatInputSchema.safeParse({ provider: 'slack', ...values });
  if (parsed.success) {
    return { ok: true, input: parsed.data };
  }
  const wrong = new Set(parsed.error.issues.map((issue) => issue.path[0]));
  return {
    ok: false,
    errors: Object.fromEntries(
      TOKEN_FIELDS.filter((field) => wrong.has(field)).map((field) => [field, MESSAGES[field]]),
    ),
  };
};
