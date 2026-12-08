import { describe, expect, it } from 'vitest';
import { readIdTokenIdentity } from '../../src';
import { fakeIdToken } from '../support/google-token-stub';

describe('readIdTokenIdentity', () => {
  it('reads subject, email, verification, audience, issuer and expiry', () => {
    const identity = readIdTokenIdentity(
      fakeIdToken({
        sub: '1234567890',
        email: 'jana@gmail.com',
        email_verified: true,
        aud: 'client-123.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
        exp: 1_763_200_800,
      }),
    );

    expect(identity).toEqual({
      subject: '1234567890',
      email: 'jana@gmail.com',
      emailVerified: true,
      audience: ['client-123.apps.googleusercontent.com'],
      issuer: 'https://accounts.google.com',
      expiresAt: new Date('2025-11-15T10:00:00.000Z'),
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
      issuer: null,
      expiresAt: null,
    });
  });

  it('answers null without a subject or with a malformed token', () => {
    expect(readIdTokenIdentity(undefined)).toBeNull();
    expect(readIdTokenIdentity(fakeIdToken({ email: 'jana@gmail.com' }))).toBeNull();
    expect(readIdTokenIdentity('not-a-token')).toBeNull();
    expect(readIdTokenIdentity('e30.bm90LWpzb24.sig')).toBeNull();
    expect(readIdTokenIdentity(fakeIdToken({ sub: '1', aud: 42 }))).toBeNull();
    expect(readIdTokenIdentity(fakeIdToken({ sub: '1', exp: '1763200800' }))).toBeNull();
  });
});
