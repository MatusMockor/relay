import type { AccountFormValues } from '@relay/client/accounts';
import { createRef, type RefObject, useState } from 'react';
import type { TextInputInstance } from 'react-native';

export type FormField = Exclude<keyof AccountFormValues, 'name'>;

export type FieldRefs = Readonly<Record<FormField, RefObject<TextInputInstance | null>>>;

const createFieldRefs = (): FieldRefs => ({
  email: createRef(),
  password: createRef(),
  senderName: createRef(),
  imapHost: createRef(),
  imapPort: createRef(),
  smtpHost: createRef(),
  smtpPort: createRef(),
});

export const useFieldRefs = (): FieldRefs => useState(createFieldRefs)[0];

export const focusField = (refs: FieldRefs, field: FormField) => (): void => {
  refs[field].current?.focus();
};
