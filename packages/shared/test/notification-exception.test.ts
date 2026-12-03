import { describe, expect, it } from 'vitest';
import {
  LabelIdSchema,
  notificationExceptionId,
  NotificationExceptionsSchema,
  SplitIdSchema,
} from '../src/domain';

const muted = { id: 'folder:lbl_1', target: { kind: 'folder', labelId: 'lbl_1' }, mode: 'never' };
const vip = {
  id: 'sender:sef@firma.sk',
  target: { kind: 'sender', email: 'Sef@Firma.sk' },
  mode: 'always',
};

describe('notificationExceptionId', () => {
  it('derives one id per target so the same target is never added twice', () => {
    expect(notificationExceptionId({ kind: 'folder', labelId: LabelIdSchema.parse('lbl_1') })).toBe(
      'folder:lbl_1',
    );
    expect(notificationExceptionId({ kind: 'split', splitId: SplitIdSchema.parse('spl_1') })).toBe(
      'split:spl_1',
    );
    expect(notificationExceptionId({ kind: 'sender', email: 'Jana@Firma.sk' })).toBe(
      'sender:jana@firma.sk',
    );
  });
});

describe('NotificationExceptionsSchema', () => {
  it('accepts exceptions whose ids follow their targets', () => {
    expect(NotificationExceptionsSchema.parse([muted, vip])).toEqual([muted, vip]);
  });

  it('rejects an id that does not belong to the target', () => {
    const forged = { ...muted, id: 'folder:lbl_2' };
    expect(NotificationExceptionsSchema.safeParse([forged]).success).toBe(false);
    expect(NotificationExceptionsSchema.safeParse([{ ...vip, id: 'whatever' }]).success).toBe(
      false,
    );
  });

  it('rejects the same target twice', () => {
    const again = { ...muted, mode: 'always' };
    expect(NotificationExceptionsSchema.safeParse([muted, vip, again]).success).toBe(false);
  });
});
