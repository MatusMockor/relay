import type { ApiErrorBody } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { describeSendFailure, MailClientError, UserFacingError } from '../src';

const failure = (body: Partial<ApiErrorBody>) =>
  describeSendFailure(new MailClientError({ code: 'provider_error', message: '', ...body }));

const PREFIX = 'Sending failed: SMTP send failed: ';

describe('describing a failed send', () => {
  it.each([
    ['connect ECONNREFUSED 127.0.0.1:3025', 'server na odosielanie je nedostupný'],
    ['Connection timeout ETIMEDOUT', 'server na odosielanie je nedostupný'],
    ['Invalid login: 535 5.7.8 Bad credentials', 'server na odosielanie odmietol prihlásenie'],
    ['self-signed certificate', 'certifikát servera na odosielanie nie je dôveryhodný'],
    ["Can't send mail - all recipients were rejected: 550 No such user", 'server ho odmietol'],
  ])('explains "%s" in Slovak and keeps it as the detail', (technical, reason) => {
    expect(failure({ message: `${PREFIX}${technical}` })).toEqual({
      message: `Mail sa neodoslal, ${reason}.`,
      detail: `${PREFIX}${technical}`,
    });
  });

  it('says only what is known about other refusals', () => {
    expect(failure({ message: 'No credentials stored' }).message).toBe('Mail sa neodoslal.');
    expect(failure({ code: 'validation_failed', message: 'x' }).message).toBe('Mail sa neodoslal.');
  });

  it.each<Partial<ApiErrorBody>>([
    { message: 'SMTP send failed: ECONNRESET', delivery: 'uncertain' },
    { code: 'internal', message: 'IPC transport failed' },
  ])('does not claim that a mail with an unknown outcome was not sent', (body) => {
    const { message, detail } = failure(body);
    expect(message).toBe(
      'Nie je isté, či sa mail odoslal. Kým ho pošleš znova, skontroluj Odoslané.',
    );
    expect(detail).toBe(body.message);
  });

  it('shows a message written for the user without a technical detail', () => {
    expect(describeSendFailure(new UserFacingError('Účet už neexistuje'))).toEqual({
      message: 'Mail sa neodoslal. Účet už neexistuje.',
    });
    expect(describeSendFailure(null)).not.toHaveProperty('detail');
  });
});
