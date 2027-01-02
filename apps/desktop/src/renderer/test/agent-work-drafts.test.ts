// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';

const TEXT = 'Doplň aj cenu dopravy.';
const KEY = { requestKey: '44444444-4444-4444-8444-444444444444' };
const ATTEMPT = {
  ...KEY,
  sourceKey: 'paperclip-1',
  files: [{ name: 'cennik.pdf', size: 3, digest: 'abc' }],
};

const startRelay = () => {
  vi.resetModules();
  return import('../src/features/agent-work/composer/work-composer-store');
};

const startDecisions = () => {
  vi.resetModules();
  return import('../src/features/agent-work/requests/decision-store');
};

const clear = () => {
  window.localStorage.clear();
};

describe('unsent work after a restart', () => {
  beforeEach(clear);
  afterEach(clear);

  it('keeps the text and what it was for with its own run', async () => {
    const note = {
      requestId: 'r'.repeat(600),
      purpose: 'return',
      optionIds: [] as string[],
    } as const;
    (await startRelay()).patchWorkComposer(PAPERCLIP_WORK, { text: TEXT, note });
    const { workComposerOf } = await startRelay();
    expect(workComposerOf(PAPERCLIP_WORK)).toMatchObject({ text: TEXT, note });
    expect(workComposerOf(HERMES_WORK).text).toBe('');
  });

  it('names the files that have to be added again', async () => {
    const file = { key: 'a', name: 'cennik.pdf', mimeType: 'application/pdf', content: new Blob() };
    (await startRelay()).patchWorkComposer(PAPERCLIP_WORK, { files: [file] });
    expect((await startRelay()).workComposerOf(PAPERCLIP_WORK)).toMatchObject({
      files: [],
      lostFiles: ['cennik.pdf'],
    });
  });

  it('treats a reply that was on its way as uncertain under the same key', async () => {
    (await startRelay()).patchWorkComposer(PAPERCLIP_WORK, {
      text: TEXT,
      send: { kind: 'sending', attempt: ATTEMPT },
    });
    expect((await startRelay()).workComposerOf(PAPERCLIP_WORK)).toMatchObject({
      text: TEXT,
      send: { kind: 'uncertain', attempt: ATTEMPT, check: 'none' },
    });
  });

  it('remembers what a reply meant when its text was written', async () => {
    (await startRelay()).patchWorkComposer(PAPERCLIP_WORK, { text: TEXT, replyKey: 'open' });
    expect((await startRelay()).workComposerOf(PAPERCLIP_WORK).replyKey).toBe('open');
  });

  it.each(['sending', 'uncertain'] as const)(
    'keeps an unconfirmed decision that was %s with its key',
    async (kind) => {
      const attempt = { ...KEY, decision: { kind: 'allowOnce' } } as const;
      const before = await startDecisions();
      before.setDecision(HERMES_WORK, 'permission-1', {
        kind,
        attempt,
        message: null,
        check: 'missing',
      });
      before.setDecision(HERMES_WORK, 'permission-2', { kind: 'done' });
      const { decisionOf } = await startDecisions();
      expect(decisionOf(HERMES_WORK, 'permission-1')).toEqual({
        kind: 'uncertain',
        attempt,
        message: null,
        check: 'none',
      });
      expect(decisionOf(HERMES_WORK, 'permission-2')).toEqual({ kind: 'idle' });
      expect(decisionOf(PAPERCLIP_WORK, 'permission-1')).toEqual({ kind: 'idle' });
    },
  );

  it('forgets what was sent', async () => {
    const before = await startRelay();
    before.patchWorkComposer(PAPERCLIP_WORK, { text: TEXT });
    before.clearWorkComposer(PAPERCLIP_WORK);
    expect((await startRelay()).workComposerOf(PAPERCLIP_WORK).text).toBe('');
  });
});
