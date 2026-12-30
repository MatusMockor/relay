import type { MailClient } from '@relay/client';
import { createDemoMailClient, type DemoMailClientOptions } from '@relay/client/demo';
import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { openThread } from '../../src/features/mail/navigation';
import { press } from '../features-support';

export const REVIEW = 'Code review: refaktor platobnej brány';
export const SUGGESTED = 'pozriem to do obeda';
export const TEXT = 'Rozpísaná odpoveď';

export const refuse = () => Promise.reject(new Error('server neodpovedá'));

export const clientWith = (options: DemoMailClientOptions = {}): MailClient =>
  createDemoMailClient({ aiStepMs: 0, ...options });

export const field = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Odpoveď' });

export const openReview = async (mail: MailClient): Promise<void> => {
  await screen.findByRole('region', { name: 'Na rade' });
  const { items } = await mail.listThreads({ view: 'inbox', q: 'Code review' });
  const found = items.find(({ subject }) => subject === REVIEW);
  expect(found).toBeDefined();
  act(() => {
    if (found !== undefined) {
      openThread(found.id);
    }
  });
  await screen.findByRole('heading', { level: 1, name: REVIEW });
  await screen.findByText('Pozriem do obeda');
};

export const typeReply = async (): Promise<void> => {
  press('r', {}, document.body);
  fireEvent.change(await field(), { target: { value: TEXT } });
};

export const bodies = async (mail: MailClient): Promise<string[]> =>
  (await mail.listDrafts()).map(({ body }) => body);
