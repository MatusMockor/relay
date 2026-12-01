import type { OutgoingMessage } from '@relay/engine';

export const buildOutgoing = (
  email: string,
  overrides: Partial<OutgoingMessage> = {},
): OutgoingMessage => ({
  from: { name: 'Test', email },
  to: [{ name: null, email }],
  cc: [],
  bcc: [],
  subject: 'Správa',
  text: 'Ahoj.',
  html: null,
  inReplyTo: null,
  references: [],
  attachments: [],
  ...overrides,
});
