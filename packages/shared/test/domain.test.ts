import { describe, expect, it } from 'vitest';
import {
  AccountCredentialsSchema,
  AiJobInputSchema,
  AiOutputSchema,
  DEFAULT_DEVICE_SETTINGS,
  DEFAULT_USER_SETTINGS,
  DeviceSettingsSchema,
  DraftContentSchema,
  ServerUrlSchema,
  SplitSchema,
  ThreadIdSchema,
  UserSettingsPatchSchema,
  UserSettingsSchema,
} from '../src/domain';
import { UpdateDraftBodySchema } from '../src/api';

describe('domain schemas', () => {
  it('ships defaults that satisfy their own schemas', () => {
    expect(UserSettingsSchema.parse(DEFAULT_USER_SETTINGS)).toEqual(DEFAULT_USER_SETTINGS);
    expect(DeviceSettingsSchema.parse(DEFAULT_DEVICE_SETTINGS)).toEqual(DEFAULT_DEVICE_SETTINGS);
  });

  it('parses every split rule variant and rejects unknown ones', () => {
    const split = {
      id: 'spl_1',
      userId: 'usr_1',
      accountId: null,
      name: 'Jira',
      order: 0,
      exclusive: true,
      hideTasks: false,
      rules: [
        { type: 'fromDomain', domain: 'atlassian.net' },
        { type: 'fromAddress', address: 'jira@firma.sk' },
        { type: 'subjectRegex', pattern: '^\\[JIRA\\]', caseSensitive: false },
        { type: 'header', name: 'X-JIRA-FingerPrint', pattern: '.+' },
        { type: 'jira', projectKeys: ['REL'] },
      ],
    };
    expect(SplitSchema.safeParse(split).success).toBe(true);
    const unknownRule = { ...split, rules: [{ type: 'fromMoon' }] };
    expect(SplitSchema.safeParse(unknownRule).success).toBe(false);
  });

  it('distinguishes password and oauth credentials', () => {
    const password = AccountCredentialsSchema.parse({ kind: 'password', password: 'x' });
    expect(password.kind).toBe('password');
    const oauth = AccountCredentialsSchema.safeParse({ kind: 'oauth', provider: 'imap' });
    expect(oauth.success).toBe(false);
  });

  it('accepts partial settings patches', () => {
    const patch = UserSettingsPatchSchema.parse({ ai: { features: { jiraTriage: false } } });
    expect(patch).toEqual({ ai: { features: { jiraTriage: false } } });
    expect(UserSettingsPatchSchema.parse({ jira: { taskEvents: ['comment'] } })).toEqual({
      jira: { taskEvents: ['comment'] },
    });
  });

  it('fills defaults for settings and splits stored before Jira routing existed', () => {
    const legacy = { notifications: 'off', density: 'normal', ai: DEFAULT_USER_SETTINGS.ai };
    expect(UserSettingsSchema.parse(legacy)).toEqual(DEFAULT_USER_SETTINGS);
    expect(DEFAULT_USER_SETTINGS.jira.taskEvents).toEqual(['mention', 'assigned']);
    const split = SplitSchema.parse({
      id: 'spl_1',
      userId: 'usr_1',
      accountId: null,
      name: 'Jira',
      order: 0,
      exclusive: true,
      rules: [{ type: 'jira', projectKeys: [] }],
    });
    expect(split.hideTasks).toBe(false);
  });

  it('rejects unknown or repeated Jira event kinds', () => {
    const parse = (taskEvents: unknown) =>
      UserSettingsPatchSchema.safeParse({ jira: { taskEvents } }).success;
    expect(parse(['mention', 'mention'])).toBe(false);
    expect(parse(['sprint'])).toBe(false);
    expect(parse([])).toBe(true);
  });

  it('reads settings stored before notification exceptions as having none', () => {
    const legacy = { notifications: 'urgent', density: 'normal', ai: DEFAULT_USER_SETTINGS.ai };
    expect(UserSettingsSchema.parse(legacy).notificationExceptions).toEqual([]);
  });

  it('accepts notification exception patches and rejects invalid targets', () => {
    const exceptions = [
      { id: 'folder:lbl_1', target: { kind: 'folder', labelId: 'lbl_1' }, mode: 'never' },
      { id: 'split:spl_1', target: { kind: 'split', splitId: 'spl_1' }, mode: 'digest' },
      { id: 'sender:a@b.sk', target: { kind: 'sender', email: 'a@b.sk' }, mode: 'always' },
    ];
    expect(UserSettingsPatchSchema.parse({ notificationExceptions: exceptions })).toEqual({
      notificationExceptions: exceptions,
    });
    const parse = (exception: unknown) =>
      UserSettingsPatchSchema.safeParse({ notificationExceptions: [exception] }).success;
    expect(
      parse({ id: 'x', target: { kind: 'sender', email: 'nie-je-email' }, mode: 'never' }),
    ).toBe(false);
    expect(parse({ id: 'x', target: { kind: 'mailbox', mailboxId: 'm' }, mode: 'never' })).toBe(
      false,
    );
    expect(parse({ id: 'x', target: { kind: 'split', splitId: 'spl_1' }, mode: 'sometimes' })).toBe(
      false,
    );
  });

  it('rejects empty ids', () => {
    expect(ThreadIdSchema.safeParse('').success).toBe(false);
  });
});

describe('ids and server urls', () => {
  it('accepts only url-safe ids', () => {
    expect(ThreadIdSchema.safeParse('thr_01JABC-x').success).toBe(true);
    expect(ThreadIdSchema.safeParse('..').success).toBe(false);
    expect(ThreadIdSchema.safeParse('a/b').success).toBe(false);
  });

  it('rejects server urls with a query or fragment', () => {
    expect(ServerUrlSchema.safeParse('https://relay.example.com').success).toBe(true);
    expect(ServerUrlSchema.safeParse('https://relay.example.com/?tenant=1').success).toBe(false);
    expect(ServerUrlSchema.safeParse('ftp://relay.example.com').success).toBe(false);
  });

  it('defaults draft attachments to an empty list', () => {
    const draft = DraftContentSchema.parse({
      accountId: 'acc_1',
      to: [],
      cc: [],
      bcc: [],
      subject: 'Ahoj',
      body: '',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
    });
    expect(draft.attachments).toEqual([]);
  });

  it('leaves draft attachments untouched when an update omits them', () => {
    expect(UpdateDraftBodySchema.parse({ subject: 'Nový predmet' })).toEqual({
      subject: 'Nový predmet',
    });
    expect(UpdateDraftBodySchema.parse({ attachments: [] })).toEqual({ attachments: [] });
  });
});

describe('ai contract', () => {
  it('keeps notifications off by default', () => {
    expect(DEFAULT_USER_SETTINGS.notifications).toBe('off');
  });

  it('parses createTask inputs and outputs', () => {
    expect(AiJobInputSchema.parse({ kind: 'createTask', threadId: 'thr_1', hint: null })).toEqual({
      kind: 'createTask',
      threadId: 'thr_1',
      hint: null,
    });
    expect(
      AiOutputSchema.parse({
        kind: 'createTask',
        threadId: 'thr_1',
        title: 'Zaplatiť',
        aiWhat: 'Do piatku.',
      }),
    ).toMatchObject({ kind: 'createTask', title: 'Zaplatiť' });
  });

  it('defaults chat answer references for results stored before they existed', () => {
    expect(AiOutputSchema.parse({ kind: 'chatAnswer', text: 'Ahoj' })).toEqual({
      kind: 'chatAnswer',
      text: 'Ahoj',
      references: [],
    });
    expect(
      AiOutputSchema.safeParse({ kind: 'chatAnswer', text: 'x', references: ['bad id!'] }).success,
    ).toBe(false);
  });
});
