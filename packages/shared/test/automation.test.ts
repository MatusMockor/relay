import { describe, expect, it } from 'vitest';
import { CreateAiJobBodySchema, ReplaceAutomationsBodySchema } from '../src/api';
import {
  type AutomationCondition,
  AutomationSchema,
  matchesCriteria,
  subjectContains,
} from '../src/domain';

const rule = (ai: Record<string, unknown>, actions: unknown[] = [{ type: 'task' }]) => ({
  automations: [
    {
      accountId: null,
      name: 'Od Tibora',
      enabled: true,
      order: 0,
      conditions: [{ type: 'jiraEvent', kind: 'mention' }],
      ai: { runner: 'claude', model: null, effort: null, instructions: null, ...ai },
      actions,
    },
  ],
});

describe('automation schemas', () => {
  it('accepts any model id with a known effort', () => {
    expect(
      ReplaceAutomationsBodySchema.safeParse(
        rule({ runner: 'codex', model: 'gpt-6-luna', effort: 'xhigh' }),
      ).success,
    ).toBe(true);
    expect(ReplaceAutomationsBodySchema.safeParse(rule({})).success).toBe(true);
  });

  it('rejects malformed model ids, unknown efforts and duplicate actions', () => {
    expect(
      ReplaceAutomationsBodySchema.safeParse(rule({ model: '--dangerous-flag' })).success,
    ).toBe(false);
    expect(
      ReplaceAutomationsBodySchema.safeParse(rule({ runner: 'codex', effort: 'ultra' })).success,
    ).toBe(false);
    expect(ReplaceAutomationsBodySchema.safeParse(rule({}, ['task', 'task'])).success).toBe(false);
    expect(ReplaceAutomationsBodySchema.safeParse(rule({}, [])).success).toBe(false);
  });

  it('reads legacy string actions as objects', () => {
    const parsed = ReplaceAutomationsBodySchema.parse(rule({}, ['summary', 'archive']));

    expect(parsed.automations[0]).toMatchObject({
      actions: [{ type: 'summary' }, { type: 'archive' }],
    });
  });

  it('accepts parameterized move and label actions', () => {
    const parsed = ReplaceAutomationsBodySchema.safeParse(
      rule({}, [
        { type: 'moveTo', mailboxId: 'mbx_1' },
        { type: 'addLabel', labelId: 'lbl_1' },
        { type: 'addLabel', labelId: 'lbl_2' },
        'markRead',
      ]),
    );

    expect(parsed.success).toBe(true);
  });

  it.each([
    [
      'the same label twice',
      [
        { type: 'addLabel', labelId: 'lbl_1' },
        { type: 'addLabel', labelId: 'lbl_1' },
      ],
    ],
    [
      'two moves',
      [
        { type: 'moveTo', mailboxId: 'mbx_1' },
        { type: 'moveTo', mailboxId: 'mbx_2' },
      ],
    ],
    ['move with archive', [{ type: 'moveTo', mailboxId: 'mbx_1' }, { type: 'archive' }]],
    ['a move without a target', [{ type: 'moveTo' }]],
    ['an unknown action', [{ type: 'forward' }]],
  ])('rejects %s', (_name, actions) => {
    expect(ReplaceAutomationsBodySchema.safeParse(rule({}, actions)).success).toBe(false);
  });

  it('accepts recipient and attachment conditions', () => {
    const body = rule({});
    const conditions = [
      { type: 'recipient', field: 'cc', match: 'domain', value: 'efabrica.sk' },
      { type: 'hasAttachment' },
    ];
    const parsed = ReplaceAutomationsBodySchema.safeParse({
      automations: body.automations.map((item) => ({ ...item, conditions })),
    });

    expect(parsed.success).toBe(true);
  });

  it('keeps stored automations strict about action objects', () => {
    const [input] = rule({}).automations;
    const stored = { ...input, id: 'automation_1', userId: 'user_1', preset: null };

    expect(AutomationSchema.safeParse(stored).success).toBe(true);
    expect(AutomationSchema.safeParse({ ...stored, actions: ['task'] }).success).toBe(false);
  });

  it('reads stored rules without a match mode or exceptions as all conditions', () => {
    const [input] = rule({}).automations;
    const parsed = AutomationSchema.parse({
      ...input,
      id: 'automation_1',
      userId: 'user_1',
      preset: null,
    });

    expect(parsed.match).toBe('all');
    expect(parsed.exceptions).toEqual([]);
  });

  it('accepts the any match mode, exceptions and the subject contains condition', () => {
    const [input] = rule({}).automations;
    const parsed = ReplaceAutomationsBodySchema.parse({
      automations: [
        {
          ...input,
          match: 'any',
          conditions: [{ type: 'subjectContains', value: '  faktúra ' }],
          exceptions: [{ type: 'fromAddress', address: 'noreply@firma.sk' }],
        },
      ],
    });

    expect(parsed.automations[0]).toMatchObject({
      match: 'any',
      conditions: [{ type: 'subjectContains', value: 'faktúra' }],
      exceptions: [{ type: 'fromAddress', address: 'noreply@firma.sk' }],
    });
  });

  it('rejects an unknown match mode, an empty subject and too many exceptions', () => {
    const [input] = rule({}).automations;
    const parse = (overrides: Record<string, unknown>) =>
      ReplaceAutomationsBodySchema.safeParse({ automations: [{ ...input, ...overrides }] }).success;

    expect(parse({ match: 'none' })).toBe(false);
    expect(parse({ conditions: [{ type: 'subjectContains', value: ' ' }] })).toBe(false);
    expect(
      parse({ exceptions: Array.from({ length: 21 }, () => ({ type: 'hasAttachment' })) }),
    ).toBe(false);
  });

  it('matches criteria with the mode and exceptions', () => {
    const subject = 'Nová FAKTÚRA od dodávateľa';
    const test = (condition: AutomationCondition) =>
      condition.type === 'subjectContains' && subjectContains(subject, condition.value);
    const faktura: AutomationCondition = { type: 'subjectContains', value: 'faktura' };
    const objednavka: AutomationCondition = { type: 'subjectContains', value: 'objednávka' };

    expect(
      matchesCriteria({ match: 'all', conditions: [faktura, objednavka], exceptions: [] }, test),
    ).toBe(false);
    expect(
      matchesCriteria({ match: 'any', conditions: [faktura, objednavka], exceptions: [] }, test),
    ).toBe(true);
    expect(
      matchesCriteria(
        {
          match: 'any',
          conditions: [objednavka, faktura],
          exceptions: [{ type: 'subjectContains', value: 'dodavatela' }],
        },
        test,
      ),
    ).toBe(false);
    expect(subjectContains(subject, '   ')).toBe(false);
  });

  it('needs a runner for the model of an AI job and leaves the model to the tool', () => {
    const input = { kind: 'summary', threadId: 'thr_1' };
    expect(
      CreateAiJobBodySchema.safeParse({ input, runner: 'claude', model: 'claude-sonnet-5-5' })
        .success,
    ).toBe(true);
    expect(CreateAiJobBodySchema.safeParse({ input, model: 'claude-sonnet-5-5' }).success).toBe(
      false,
    );
    expect(
      CreateAiJobBodySchema.safeParse({ input, runner: 'codex', model: 'gpt-99-nova' }).success,
    ).toBe(true);
    expect(
      CreateAiJobBodySchema.safeParse({ input, runner: 'codex', model: '-c evil' }).success,
    ).toBe(false);
  });
});
