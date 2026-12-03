import { describe, expect, it } from 'vitest';
import {
  AccountIdSchema,
  LabelIdSchema,
  type NotificationDelivery,
  type NotificationException,
  type NotificationExceptionMode,
  type NotificationExceptionTarget,
  type NotificationMode,
  notificationExceptionId,
  resolveNotificationDelivery,
  SplitIdSchema,
  ThreadIdSchema,
  type ThreadSummary,
} from '../src/domain';

const sentry = LabelIdSchema.parse('lbl_sentry');
const newsletters = SplitIdSchema.parse('split_newsletters');

const thread = (overrides: Partial<ThreadSummary> = {}): ThreadSummary => ({
  id: ThreadIdSchema.parse('thr_1'),
  accountId: AccountIdSchema.parse('acc_1'),
  subject: 'Chyba v produkcii',
  participants: [
    { name: 'Sentry', email: 'Alerts@Sentry.io' },
    { name: 'Ja', email: 'ja@firma.sk' },
  ],
  lastMessageAt: '2026-11-15T08:00:00.000Z',
  messageCount: 1,
  unread: true,
  snippet: '',
  aiOneLiner: null,
  jiraKey: null,
  jiraActor: null,
  splitIds: [],
  labelIds: [],
  state: 'inbox',
  remindAt: null,
  hasDraft: false,
  ...overrides,
});

const exception = (
  target: NotificationExceptionTarget,
  mode: NotificationExceptionMode,
): NotificationException => ({ id: notificationExceptionId(target), target, mode });

const folder = (mode: NotificationExceptionMode) =>
  exception({ kind: 'folder', labelId: sentry }, mode);
const split = (mode: NotificationExceptionMode) =>
  exception({ kind: 'split', splitId: newsletters }, mode);
const sender = (email: string, mode: NotificationExceptionMode) =>
  exception({ kind: 'sender', email }, mode);

const resolve = (
  summary: ThreadSummary,
  notifications: NotificationMode,
  notificationExceptions: readonly NotificationException[] = [],
): NotificationDelivery =>
  resolveNotificationDelivery(summary, { notifications, notificationExceptions });

const MODES: readonly NotificationMode[] = ['off', 'digest', 'urgent'];
const EXCEPTION_MODES: readonly [NotificationExceptionMode, NotificationDelivery][] = [
  ['never', 'silent'],
  ['digest', 'digest'],
  ['always', 'immediate'],
];

describe('resolveNotificationDelivery', () => {
  it.each([
    ['off', 'silent'],
    ['digest', 'digest'],
    ['urgent', 'immediate'],
  ] as const)('follows the %s mode for main tab mail without exceptions', (mode, expected) => {
    expect(resolve(thread(), mode)).toBe(expected);
  });

  it.each(MODES)('keeps split mail quiet in %s mode without exceptions', (mode) => {
    expect(resolve(thread({ splitIds: [newsletters] }), mode)).toBe('silent');
  });

  it.each(MODES)('ignores exceptions that do not match in %s mode', (mode) => {
    const unrelated = [
      exception({ kind: 'folder', labelId: LabelIdSchema.parse('lbl_other') }, 'always'),
      exception({ kind: 'split', splitId: SplitIdSchema.parse('split_other') }, 'never'),
      sender('ja@firma.sk', 'never'),
    ];
    expect(resolve(thread(), mode, unrelated)).toBe(resolve(thread(), mode));
  });

  describe.each(MODES)('in %s mode', (mode) => {
    it.each(EXCEPTION_MODES)('a %s folder exception gives %s', (exceptionMode, expected) => {
      expect(resolve(thread({ labelIds: [sentry] }), mode, [folder(exceptionMode)])).toBe(expected);
    });

    it.each(EXCEPTION_MODES)('a %s split exception gives %s', (exceptionMode, expected) => {
      expect(resolve(thread({ splitIds: [newsletters] }), mode, [split(exceptionMode)])).toBe(
        expected,
      );
    });

    it.each(EXCEPTION_MODES)('a %s sender exception gives %s', (exceptionMode, expected) => {
      expect(resolve(thread(), mode, [sender('alerts@sentry.io', exceptionMode)])).toBe(expected);
    });
  });

  it.each([
    [['always', 'digest'], 'digest'],
    [['always', 'never'], 'silent'],
    [['digest', 'never'], 'silent'],
    [['never', 'always', 'digest'], 'silent'],
    [['always', 'always'], 'immediate'],
  ] as const)('lets the most restrictive of %j win', (modes, expected) => {
    const summary = thread({ labelIds: [sentry], splitIds: [newsletters] });
    const targets = [
      folder,
      split,
      (mode: NotificationExceptionMode) => sender('ALERTS@sentry.io', mode),
    ];
    const matching = modes.map((mode, index) => (targets[index] ?? folder)(mode));
    expect(resolve(summary, 'urgent', matching)).toBe(expected);
  });

  it('matches the sender as the first participant ignoring case', () => {
    expect(resolve(thread(), 'urgent', [sender('ALERTS@SENTRY.IO', 'never')])).toBe('silent');
    expect(resolve(thread({ participants: [] }), 'urgent', [sender('a@b.sk', 'never')])).toBe(
      'immediate',
    );
  });

  it('does not match a sender who is only a recipient', () => {
    expect(resolve(thread(), 'off', [sender('ja@firma.sk', 'always')])).toBe('silent');
  });

  it.each(['done', 'trash', 'spam', 'reminder'] as const)(
    'stays silent for %s threads whatever the exceptions say',
    (state) => {
      expect(resolve(thread({ state, labelIds: [sentry] }), 'urgent', [folder('always')])).toBe(
        'silent',
      );
    },
  );
});

describe('notificationExceptionId', () => {
  it('derives one id per target so the same target is never added twice', () => {
    expect(notificationExceptionId({ kind: 'folder', labelId: sentry })).toBe('folder:lbl_sentry');
    expect(notificationExceptionId({ kind: 'split', splitId: newsletters })).toBe(
      'split:split_newsletters',
    );
    expect(notificationExceptionId({ kind: 'sender', email: 'Jana@Firma.sk' })).toBe(
      'sender:jana@firma.sk',
    );
  });
});
