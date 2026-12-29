import type { ApiErrorBody } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { describeSendFailure, MailClientError, UserFacingError } from '../src';

const failure = (body: Partial<ApiErrorBody>, status: number | null = null) =>
  describeSendFailure(
    new MailClientError({ code: 'provider_error', message: '', ...body }, status),
  );

const UNCERTAIN = 'Nie je isté, či sa mail odoslal. Kým ho pošleš znova, skontroluj Odoslané.';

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
    { code: 'conflict', message: 'The draft is already being sent' },
    { code: 'not_found', message: 'Draft d-1 was not found' },
  ])('does not claim that a mail with an unknown outcome was not sent', (body) => {
    const { message, detail } = failure(body);
    expect(message).toBe(UNCERTAIN);
    expect(detail).toBe(body.message);
  });

  it.each([
    'Connection closed',
    'read ECONNRESET',
    'Connection timeout ETIMEDOUT',
    'Unexpected socket close',
  ])('does not trust an older server that cannot mark "%s" as uncertain', (technical) => {
    expect(failure({ message: `${PREFIX}${technical}` }, 502).message).toBe(UNCERTAIN);
  });

  it.each([
    ['connect ECONNREFUSED 127.0.0.1:3025', 'Mail sa neodoslal, server na odosielanie je'],
    ['Invalid login: 535 5.7.8 Bad credentials', 'Mail sa neodoslal, server na odosielanie'],
    ['self-signed certificate', 'Mail sa neodoslal, certifikát servera'],
    ['550 No such user', 'Mail sa neodoslal, server ho odmietol.'],
  ])('trusts an older server when "%s" proves the refusal', (technical, message) => {
    expect(failure({ message: `${PREFIX}${technical}` }, 502).message).toContain(message);
  });

  it('shows a message written for the user without a technical detail', () => {
    expect(describeSendFailure(new UserFacingError('Účet už neexistuje'))).toEqual({
      message: 'Mail sa neodoslal. Účet už neexistuje.',
    });
    expect(describeSendFailure(null)).not.toHaveProperty('detail');
  });
});
