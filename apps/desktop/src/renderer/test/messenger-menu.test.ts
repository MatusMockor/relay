import type { ChatMessage } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { messageMenuItems } from '../src/features/messenger/message/message-menu-items';
import { chatMessage } from './support/chat-messages';

const SENT = new Date(2026, 11, 29, 9, 0);

const labels = (
  patch: Partial<ChatMessage>,
  options: { readonly canWrite?: boolean; readonly inThread?: boolean } = {},
) =>
  messageMenuItems({
    message: chatMessage(SENT, patch),
    canWrite: options.canWrite ?? true,
    inThread: options.inThread ?? false,
    extensions: [{ id: 'check', label: 'Skontrolovať v kóde', run: () => undefined }],
  }).map((item) => (item.type === 'item' ? item.label : '-'));

describe('message menu', () => {
  it('offers thread, reaction, copy, link and the extension for a message of someone else', () => {
    expect(labels({})).toEqual([
      'Odpovedať vo vlákne',
      'Pridať reakciu',
      '-',
      'Kopírovať',
      'Otvoriť v Slacku',
      '-',
      'Skontrolovať v kóde',
    ]);
  });

  it('adds edit and delete only to own messages', () => {
    expect(labels({ isOwn: true }).slice(-2)).toEqual(['Upraviť', 'Vymazať…']);
  });

  it('sends the owner to Slack when an edit would lose formatting', () => {
    const blocks: ChatMessage['blocks'] = [{ type: 'code', text: 'x' }];

    expect(labels({ isOwn: true, blocks }).slice(-2)).toEqual(['Upraviť v Slacku', 'Vymazať…']);
  });

  it('keeps only reading actions without write access', () => {
    expect(labels({ isOwn: true }, { canWrite: false })).toEqual([
      'Kopírovať',
      'Otvoriť v Slacku',
      '-',
      'Skontrolovať v kóde',
    ]);
    expect(labels({ replyCount: 2 }, { canWrite: false })[0]).toBe('Zobraziť vlákno');
  });

  it('does not offer a thread inside a thread', () => {
    expect(labels({}, { inThread: true })[0]).toBe('Pridať reakciu');
  });

  it('offers only copy and link for system messages', () => {
    expect(labels({ isSystem: true })).toEqual(['Kopírovať', 'Otvoriť v Slacku']);
  });
});
