import { act, fireEvent, screen } from '@testing-library/react-native';
import { REMOVAL_MESSAGE } from '../../src/features/accounts/use-remove-account';
import { rootNavigation } from '../../src/navigation/root-navigation';
import { openAccountsFromPicker, removalQuestion, removeButtonFor } from './accounts-driver';
import { pressAlertButton, spyOnAlert } from './composer-driver';

export const pressRemove = async (email: string): Promise<ReturnType<typeof spyOnAlert>> => {
  const alert = spyOnAlert();
  await fireEvent.press(removeButtonFor(email));
  expect(alert).toHaveBeenLastCalledWith(removalQuestion(email), REMOVAL_MESSAGE, [
    { text: 'Zrušiť', style: 'cancel' },
    expect.objectContaining({ text: 'Odobrať', style: 'destructive' }),
  ]);
  return alert;
};

export const removeAccountOnScreen = async (email: string): Promise<void> => {
  await pressAlertButton(await pressRemove(email), 'Odobrať');
};

export const removeThroughPicker = async (email: string, scopeLabel?: string): Promise<void> => {
  await openAccountsFromPicker(scopeLabel);
  await removeAccountOnScreen(email);
};

export const leaveAccounts = async (): Promise<void> => {
  await act(() => {
    rootNavigation.goBack();
  });
};

export const scopeControl = (label: string) =>
  screen.queryByRole('button', { name: `Účet: ${label}` });
