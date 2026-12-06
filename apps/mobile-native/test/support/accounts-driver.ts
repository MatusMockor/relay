import { ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { fireEvent, screen } from '@testing-library/react-native';
import { z } from 'zod';
import { MANAGE_ACCOUNTS } from '../../src/features/inbox/ManageAccountsAction';

export { MANAGE_ACCOUNTS };

type Element = ReturnType<typeof screen.getByText>;

export const ACCOUNTS_TITLE = 'Účty';
export const REMOVE_FAILED_PREFIX = 'Účet sa nepodarilo odobrať: ';

const LabelSchema = z.object({ accessibilityLabel: z.string() });

export const openAccountsFromPicker = async (scopeLabel = ALL_ACCOUNTS_LABEL): Promise<void> => {
  await fireEvent.press(await screen.findByRole('button', { name: `Účet: ${scopeLabel}` }));
  await fireEvent.press(await screen.findByRole('button', { name: MANAGE_ACCOUNTS }));
  await screen.findByRole('header', { name: ACCOUNTS_TITLE });
};

export const accountRowLabels = (): string[] =>
  screen
    .queryAllByTestId('account-row')
    .map((row) => LabelSchema.parse(row.props).accessibilityLabel);

export const removeButtonFor = (email: string): Element =>
  screen.getByRole('button', { name: `Odobrať ${email}` });

export const removalQuestion = (email: string): string => `Odobrať účet ${email}?`;
