import { describe, expect, it } from 'vitest';
import { readIdTokenIdentity } from '../../src';
import { fakeIdToken } from '../support/google-token-stub';

describe('readIdTokenIdentity', () => {
  it('reads subject, email, verification and audience', () => {
    const identity = readIdTokenIdentity(
      fakeIdToken({
        sub: '1234567890',
        email: 'jana@gmail.com',
        email_verified: true,
        aud: 'client-123.apps.googleusercontent.com',
      }),
    );

    expect(identity).toEqual({
      subject: '1234567890',
      email: 'jana@gmail.com',
      emailVerified: true,
      audience: ['client-123.apps.googleusercontent.com'],
    });
  });

  it('accepts an audience list', () => {
    const identity = readIdTokenIdentity(
      fakeIdToken({ sub: '1234567890', aud: ['client-123', 'client-456'] }),
    );

    expect(identity).toEqual({
      subject: '1234567890',
      email: null,
      emailVerified: false,
      audience: ['client-123', 'client-456'],
    });
  });

  it('answers null without a subject or with a malformed token', () => {
    expect(readIdTokenIdentity(undefined)).toBeNull();
    expect(readIdTokenIdentity(fakeIdToken({ email: 'jana@gmail.com' }))).toBeNull();
    expect(readIdTokenIdentity('not-a-token')).toBeNull();
    expect(readIdTokenIdentity('e30.bm90LWpzb24.sig')).toBeNull();
    expect(readIdTokenIdentity(fakeIdToken({ sub: '1', aud: 42 }))).toBeNull();
  });
});
