import { buildReplyDraft } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailAccount, ThreadDetail } from '@relay/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type ComposerSession,
  isChanged,
  newMailSession,
  outgoingDraft,
  problemOf,
  replySession,
} from '../src/compose/composer-session';

const JANA = { name: 'Jana', email: 'jana@b.sk' };

describe('composer session', () => {
  let accounts: readonly MailAccount[];
  let primary: MailAccount;
  let detail: ThreadDetail;

  const edited = (
    content: Partial<ComposerSession['content']>,
    recipientText = '',
  ): ComposerSession => {
    const session = newMailSession(primary);
    return { ...session, content: { ...session.content, ...content }, recipientText };
  };

  beforeAll(async () => {
    const client = createDemoMailClient();
    accounts = await client.listAccounts();
    primary = accounts.find(({ isPrimary }) => isPrimary) as MailAccount;
    detail = await client.getThread(demoIds.thread('os-chata'));
    expect(detail.thread.accountId).not.toBe(primary.id);
  });

  it('starts empty and unchanged', () => {
    const session = newMailSession(primary);
    expect(session.content).toEqual({
      accountId: primary.id,
      to: [],
      cc: [],
      bcc: [],
      subject: '',
      body: '',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    });
    expect(session.initial).toEqual({ content: session.content, recipientText: '' });
    expect(isChanged(session)).toBe(false);
  });

  it('replies from the account of the thread like the shared rule', () => {
    const account = accounts.find(({ id }) => id === detail.thread.accountId) as MailAccount;
    const session = replySession(detail, accounts);
    expect(session.content).toEqual(buildReplyDraft(detail, '', account, accounts));
    expect(session.content.body).toBe('');
    expect(isChanged(session)).toBe(false);
  });

  it('keeps a missing account of the thread, so the editor can report it', () => {
    const rest = accounts.filter(({ id }) => id !== detail.thread.accountId);
    const { content } = replySession(detail, rest);
    expect(content.accountId).toBe(detail.thread.accountId);
    expect(content.to).toEqual(buildReplyDraft(detail, '', primary, rest).to);
  });

  it('finds every kind of change', () => {
    const other = accounts.find(({ id }) => id !== primary.id) as MailAccount;
    const changes = [
      edited({ accountId: other.id }),
      edited({ to: [JANA] }),
      edited({ subject: 'Víkend' }),
      edited({ body: 'Ahoj' }),
      edited({}, 'jana'),
    ];
    expect(changes.map(isChanged)).toEqual(changes.map(() => true));
  });

  it('compares values, so text that is put back is not a change', () => {
    const start = { ...newMailSession(primary).content, to: [JANA] };
    const session: ComposerSession = {
      content: { ...start, to: [{ email: 'jana@b.sk', name: 'Jana' }] },
      recipientText: '',
      initial: { content: start, recipientText: '' },
    };
    expect(isChanged(session)).toBe(false);
    expect(isChanged({ ...session, content: { ...start, to: [{ ...JANA, name: 'Janka' }] } })).toBe(
      true,
    );
  });

  it('assigns every problem to its field', () => {
    expect(problemOf(edited({ body: 'Ahoj' }, 'zle'))).toEqual({
      field: 'recipients',
      message: 'Oprav neplatnú adresu zle',
    });
    expect(problemOf(edited({ to: [{ name: null, email: 'zle' }, JANA], body: 'Ahoj' }))).toEqual({
      field: 'recipients',
      message: 'Oprav neplatnú adresu zle',
    });
    expect(problemOf(edited({ body: 'Ahoj' }))).toEqual({
      field: 'recipients',
      message: 'Doplň, komu správu posielaš',
    });
    expect(problemOf(edited({ to: [JANA], body: '  ' }))).toEqual({
      field: 'body',
      message: 'Správa je prázdna',
    });
    expect(problemOf(edited({ to: [JANA], body: 'Ahoj' }))).toBeNull();
  });

  it('sends the chips and the unfinished text without duplicates', () => {
    const session = edited({ to: [JANA], body: 'Ahoj' }, 'JANA@b.sk; Peter <p@b.sk>');
    expect(outgoingDraft(session)).toEqual({
      ...session.content,
      to: [JANA, { name: 'Peter', email: 'p@b.sk' }],
    });
    expect(session.content.to).toEqual([JANA]);
  });
});
