// @vitest-environment jsdom
import './support/node-abort-globals';
import { writeFile } from 'node:fs/promises';
import { buildDemoState, type DemoState } from '@relay/client/demo';
import type { AccountId } from '@relay/shared';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JsonRecoveryCopyRepository } from '../../src/main/recovery/json-recovery-copy-repository';
import { gate, press } from '../../src/renderer/test/features-support';
import { later } from '../../src/renderer/test/support/later';
import { resetStores } from '../../src/renderer/test/support/render-app';
import { createTempDir, type TempDir } from '../main/support/temp-dir';
import { change, startDesktop, writeMessage } from './support/closing-desktop';
import {
  bodies,
  createRecoveryDesktop,
  notices,
  openNotice,
  type RecoveryDesktop,
  refuse,
  UNSAVED,
} from './support/recovery-desktop';

const LOST = /sa nepodarilo uložiť text do Konceptov ani do tohto počítača/;
const LONG = `Predmet ${'x'.repeat(1_200)}`;
const LONG_WAIT_MS = 7_000;

describe('closing a window whose text cannot be stored', () => {
  let dir: TempDir;
  let state: DemoState;
  let broken: JsonRecoveryCopyRepository;

  beforeEach(async () => {
    resetStores();
    dir = await createTempDir();
    await writeFile(dir.file('nie-je-priecinok'), '');
    broken = new JsonRecoveryCopyRepository(dir.file('nie-je-priecinok/unsaved-mail.json'));
    state = buildDemoState(new Date());
  });
  afterEach(async () => {
    vi.useRealTimers();
    resetStores();
    await dir.remove();
  });

  it('keeps the window open, says so and lets the second attempt through', async () => {
    const { window, isOpen, close } = await startDesktop({
      state,
      recoveryCopies: broken,
      draftWrites: refuse,
    });
    writeMessage('Nikde neuložený');
    window.close();
    await screen.findByText(LOST);
    expect(isOpen()).toBe(true);
    expect(document.body.hasAttribute('inert')).toBe(false);
    expect(screen.getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
      'value',
      'Nikde neuložený',
    );

    later(2_000);
    await close();
  });

  it('warns again when the text changed after the warning', async () => {
    const { window, isOpen, close } = await startDesktop({
      state,
      recoveryCopies: broken,
      draftWrites: refuse,
    });
    const body = writeMessage('Prvá verzia');
    window.close();
    await screen.findByText(LOST);
    change(body, 'Druhá verzia');
    window.close();
    await waitFor(() => {
      expect(document.body.hasAttribute('inert')).toBe(true);
    });
    await waitFor(() => {
      expect(document.body.hasAttribute('inert')).toBe(false);
    });
    expect(isOpen()).toBe(true);
    later(2_000);
    await close();
  });

  it('closes normally once the text can be saved', async () => {
    let works = false;
    const { window, close } = await startDesktop({
      state,
      recoveryCopies: broken,
      draftWrites: () => (works ? Promise.resolve() : refuse()),
    });
    writeMessage('Uložený na druhý raz');
    window.close();
    await screen.findByText(LOST);
    works = true;
    await close();
    expect(bodies(state).filter((body) => body === 'Uložený na druhý raz')).toHaveLength(1);
  });

  it(
    'also stays open when the server does not answer',
    async () => {
      const { window, isOpen } = await startDesktop({
        state,
        recoveryCopies: broken,
        draftWrites: () => gate().wait(),
      });
      press('Enter', { ctrlKey: true }, writeMessage('Bez odpovede'));
      window.close();
      await screen.findByText(LOST, {}, { timeout: LONG_WAIT_MS });
      expect(isOpen()).toBe(true);
    },
    LONG_WAIT_MS * 2,
  );
});

describe('a subject longer than a draft allows', () => {
  let desktop: RecoveryDesktop;

  beforeEach(async () => {
    desktop = await createRecoveryDesktop();
  });
  afterEach(() => desktop.end());

  it('is kept whole and comes back as a draft that can be saved', async () => {
    const first = await desktop.start({ draftWrites: refuse });
    writeMessage('Text správy', LONG);
    await first.close();

    await desktop.start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED.replace('Zmluva', `${LONG.slice(0, 80)}…`)]);
    });
    openNotice();
    await desktop.settled();
    const draft = desktop.state.drafts.find(({ body }) => body.includes('Text správy'));
    expect(draft?.subject.length).toBeLessThanOrEqual(998);
    expect(draft?.body).toBe(`${LONG}\n\nText správy`);
  });

  it('never moves an address it cannot use into the text', async () => {
    const accountId = desktop.state.accounts[0]?.id as AccountId;
    await desktop.recoveryCopies.put({
      id: crypto.randomUUID(),
      content: {
        accountId,
        to: [{ name: null, email: 'eva@firma.sk' }],
        cc: [{ name: null, email: 'peter(zavináč)firma.sk' }],
        bcc: [{ name: 'Tajný', email: 'tajny@' }],
        subject: 'Zmluva',
        body: 'Text správy',
        inReplyToThreadId: null,
        inReplyToMessageId: null,
        attachments: [],
      },
      stage: 'writing',
      messageIdHeader: null,
      savedAt: new Date().toISOString(),
    });
    await desktop.start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
    openNotice();
    await desktop.settled();
    expect(
      await screen.findByText(
        'Tieto adresy zadaj znova. Kópia: peter(zavináč)firma.sk. Skrytá kópia: tajny@.',
      ),
    ).toBeDefined();
    const draft = desktop.state.drafts.find(({ subject }) => subject === 'Zmluva');
    expect(draft?.body).toBe('Text správy');
    expect(draft?.to).toEqual([{ name: null, email: 'eva@firma.sk' }]);
    expect(draft?.bcc).toEqual([]);
  });
});
