import { describe, expect, it } from 'vitest';
import { createRequestKey, createSourceFingerprint, threadUrl } from '../src';
import { launchRequest } from './support';

describe('createRequestKey', () => {
  const parts = { kind: 'slack', messageIds: ['2', '1'], action: 'check', draftId: 'd' } as const;

  it('ignores the message order and changes with everything else', () => {
    const key = createRequestKey(parts);

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(createRequestKey({ ...parts, messageIds: ['1', '2'] })).toBe(key);
    expect(createRequestKey({ ...parts, action: 'fix' })).not.toBe(key);
    expect(createRequestKey({ ...parts, draftId: 'e' })).not.toBe(key);
  });
});

describe('threadUrl', () => {
  it('escapes ids the way T3 Code does', () => {
    expect(threadUrl('env-1', "mcp:launch:a.b!c'(d)*~")).toBe(
      'https://app.t3.codes/threads/env-1/mcp%3Alaunch%3Aa%2Eb%21c%27%28d%29%2A%7E',
    );
  });
});

describe('createSourceFingerprint', () => {
  const { container } = launchRequest();
  const source = { container, messages: [{ id: '2' }, { id: '1' }] };

  it('depends only on the kind, the container and the set of messages', () => {
    const fingerprint = createSourceFingerprint(source);

    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
    const renamed = {
      container: { ...container, name: 'nove' },
      messages: [{ id: '1' }, { id: '2' }],
    };
    expect(createSourceFingerprint(renamed)).toBe(fingerprint);
    for (const change of [{ kind: 'mail' as const }, { containerId: 'iny' }]) {
      const changed = { ...source, container: { ...container, ...change } };
      expect(createSourceFingerprint(changed)).not.toBe(fingerprint);
    }
    expect(createSourceFingerprint({ ...source, messages: [{ id: '1' }] })).not.toBe(fingerprint);
  });
});
