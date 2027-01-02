import { within } from '@testing-library/react';
import { openDialog } from '../../../src/renderer/test/support/new-work';
import { choose } from './launcher-app';

export const LAUNCH = 't3_thread_launch';
export const TEXT = 'Pridaj export objednávok do CSV.';

export const openThreadPane = async (): Promise<HTMLElement> => {
  const dialog = await openDialog('t3');
  await within(dialog).findByRole('option', { name: 'Iba skontrolovať' });
  choose(dialog, 'Projekt', 'Ukážkový projekt');
  return dialog;
};
