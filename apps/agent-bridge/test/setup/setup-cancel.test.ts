import { describe, expect, it, vi } from 'vitest';
import { TEAM, applicationResponse } from './support/application-fixture';
import { Prompt } from './support/prompts';
import { CTRL_C } from './support/scripted-terminal';
import { OTHER_TOKEN, SetupHarness, TOKEN } from './support/setup-harness';

type Answers = readonly (readonly [string, string])[];

const UNCHANGED = 'nastavenie ostalo bez zmeny';
const CONFIRMED: Answers = [
  [Prompt.token, TOKEN],
  [Prompt.isOwner, ''],
];
const REGISTERED: Answers = [...CONFIRMED, [Prompt.register, 'n']];
const INSTALLED: Answers = [...REGISTERED, [Prompt.installed, 'n']];

describe('Ctrl+C before agent-bridge setup saves', () => {
  it.each<[string, Answers]>([
    [Prompt.token, []],
    [Prompt.isOwner, [[Prompt.token, TOKEN]]],
  ])('at "%s" creates nothing', async (prompt, answers) => {
    const harness = await SetupHarness.start();
    const { terminal, finish } = harness.open();
    await terminal.answer(...answers);
    await terminal.type(prompt, CTRL_C);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(130);
    expect(text).toContain(UNCHANGED);
    expect(terminal.isRaw).toBe(false);
    expect(await harness.configuration()).toEqual({});
  });

  it('at the user ID creates nothing', async () => {
    const harness = await SetupHarness.start();
    harness.application = applicationResponse({ team: TEAM });
    const { terminal, finish } = harness.open();
    await terminal.answer([Prompt.token, TOKEN]);
    await terminal.type(Prompt.ownerId, CTRL_C);
    expect((await finish()).exitCode).toBe(130);
    expect(await harness.configuration()).toEqual({});
  });

  it.each<[string, Answers]>([
    [Prompt.storedToken, []],
    [
      Prompt.replace,
      [
        [Prompt.storedToken, 'n'],
        [Prompt.token, TOKEN],
        [Prompt.isOwner, ''],
      ],
    ],
  ])('at "%s" keeps the existing configuration', async (prompt, answers) => {
    const harness = await SetupHarness.start();
    await harness.configure(['T3_MCP_URL=http://127.0.0.1:4999/mcp'], OTHER_TOKEN);
    const before = await harness.configuration();
    const { terminal, finish } = harness.open();
    await terminal.answer(...answers);
    await terminal.type(prompt, CTRL_C);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(130);
    expect(text).toContain(UNCHANGED);
    expect(await harness.configuration()).toEqual(before);
  });

  it.each(['SIGINT', 'SIGTERM', 'SIGHUP'])(
    'or %s while Discord is answering creates nothing',
    async (signal) => {
      const harness = await SetupHarness.start();
      let release = (): void => undefined;
      harness.discord.override = () =>
        new Promise((resolve) => {
          release = () => {
            resolve(null);
          };
        });
      const { terminal, signals, finish } = harness.open();
      await terminal.answer([Prompt.token, TOKEN]);
      await vi.waitFor(() => {
        expect(harness.discord.requests).toHaveLength(1);
      });
      signals.emit(signal, signal);
      const { exitCode, text } = await finish();
      release();

      expect(exitCode).toBe(130);
      expect(text).toContain(UNCHANGED);
      expect(await harness.configuration()).toEqual({});
    },
  );
});

describe('Ctrl+C after agent-bridge setup saved', () => {
  it('during the registration does not call it skipped', async () => {
    const harness = await SetupHarness.start();
    const { terminal, signals, finish } = harness.open();
    await terminal.answer(...CONFIRMED);
    await terminal.waitFor(Prompt.register);
    let release = (): void => undefined;
    harness.discord.override = () =>
      new Promise((resolve) => {
        release = () => {
          resolve(null);
        };
      });
    terminal.input.write('a\r');
    await vi.waitFor(() => {
      expect(harness.discord.requests).toHaveLength(2);
    });
    signals.emit('SIGINT', 'SIGINT');
    const { exitCode, text } = await finish();
    release();

    expect(exitCode).toBe(130);
    expect(text).toContain('[NEPOTVRDENÉ] Registrácia príkazov, prerušené počas behu');
    expect(text).toContain('[PRESKOČENÉ] Pridanie aplikácie do Discordu');
  });

  it.each<[string, Answers]>([
    [Prompt.register, CONFIRMED],
    [Prompt.installed, REGISTERED],
    [Prompt.signIn, INSTALLED],
    [Prompt.allowEdits, [...INSTALLED, [Prompt.signIn, 'a']]],
    [Prompt.pairing, [...INSTALLED, [Prompt.signIn, 'a'], [Prompt.allowEdits, 'n']]],
    [Prompt.doctor, [...INSTALLED, [Prompt.signIn, 'n']]],
  ])('at "%s" keeps the saved settings and lists the rest', async (prompt, answers) => {
    const harness = await SetupHarness.start();
    const { terminal, finish } = harness.open();
    await terminal.answer(...answers);
    await terminal.type(prompt, CTRL_C);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(130);
    expect(text).not.toContain(UNCHANGED);
    expect(text).toContain('Nastavenie je uložené.');
    expect(text).toContain('[PRESKOČENÉ] Kontrola, dokončíš cez: bin/agent-bridge doctor');
    const { name } = await harness.savedToken();
    expect(Object.keys(await harness.configuration()).sort()).toEqual([name, 'env'].sort());
    expect(harness.discord.requests).toHaveLength(1);
  });
});
