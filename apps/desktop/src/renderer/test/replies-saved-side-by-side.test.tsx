// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { type Gate, gate, press, settle } from './features-support';
import { renderNext, resetNext } from './support/render-next';
import {
  bodies,
  clientWith,
  field,
  openReview,
  refuse,
  SUGGESTED,
  TEXT,
  typeReply,
} from './support/review-mail';

const clientFailingFirst = (first: Gate) => {
  const writes = [() => first.wait().then(refuse)];
  return clientWith({ draftWrites: () => writes.shift()?.() ?? Promise.resolve() });
};

const closeEditor = async (): Promise<void> => {
  press('Escape', {}, await field());
  await waitFor(() => {
    expect(useUiStore.getState().reply).toBeNull();
  });
};

const startWithSuggestion = async (first: Gate) => {
  const mail = clientFailingFirst(first);
  renderNext({ mail });
  await openReview(mail);
  await typeReply();
  await closeEditor();
  press('1', { code: 'Digit1' }, document.body);
  expect((await field()).value).toContain(SUGGESTED);
  return mail;
};

const fail = async (first: Gate): Promise<void> => {
  await act(async () => {
    first.open();
    await first.wait();
  });
  await settle();
};

describe('two replies of one thread saved at the same time', () => {
  beforeEach(resetNext);
  afterEach(resetNext);

  it('returns the first one when it fails after the second one was saved', async () => {
    const first = gate();
    const mail = await startWithSuggestion(first);
    await closeEditor();
    await screen.findByText('Koncept uložený');

    await fail(first);

    expect((await field()).value).toBe(TEXT);
    expect((await bodies(mail)).some((body) => body.includes(SUGGESTED))).toBe(true);
  });

  it('returns the first one once the second one is closed', async () => {
    const first = gate();
    await startWithSuggestion(first);

    await fail(first);
    expect((await field()).value).toContain(SUGGESTED);

    press('Escape', {}, await field());
    await waitFor(async () => {
      expect((await field()).value).toBe(TEXT);
    });
  });
});
