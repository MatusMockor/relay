import type { TokenHttpResponse, TokenTransport } from '@relay/mail-core';

export interface RecordedTokenForm {
  readonly url: string;
  readonly form: Readonly<Record<string, string>>;
}

export class RecordingTokenTransport implements TokenTransport {
  readonly forms: RecordedTokenForm[] = [];
  private readonly replies: TokenHttpResponse[] = [];

  answer(body: unknown, status = 200): void {
    this.replies.push({ status, body });
  }

  postForm(url: string, form: Readonly<Record<string, string>>): Promise<TokenHttpResponse> {
    this.forms.push({ url, form: { ...form } });
    const reply = this.replies.shift() ?? { status: 500, body: { error: 'not_configured' } };
    return Promise.resolve(reply);
  }
}

export const fakeGoogleIdToken = (claims: Record<string, unknown>): string =>
  ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');
