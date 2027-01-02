import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEVICE_SETTINGS,
  DeviceSettingsPatchSchema,
  DeviceSettingsSchema,
  isAgentOverviewEnabled,
  isChatEnabled,
  isDiscordLaunchEnabled,
  isLauncherEnabled,
  SOURCE_KEYS,
  visibleAgentSources,
  visibleSources,
  withSourceHidden,
} from '../src/domain';

const stored = {
  savedServers: [],
  activeServerUrl: null,
  mode: 'local',
  panelWidths: { sidebar: 240, list: 420, rightPanel: 320 },
  selectedAccountId: null,
  theme: 'dark',
  offlineWindow: '6m',
};

describe('source visibility', () => {
  it('shows every source by default, also for settings stored before it existed', () => {
    expect(visibleSources(DEFAULT_DEVICE_SETTINGS)).toEqual(SOURCE_KEYS);
    expect(DeviceSettingsSchema.parse(stored)).toEqual({
      ...stored,
      hiddenSources: [],
      discord: { shortcuts: [], notifications: false },
      agentNotifications: { waiting: true, failed: true, done: false, muted: [] },
    });
  });

  it('loads a file with the old feature switches and drops them', () => {
    const features = { chat: false, discord: true, launcher: false, agentOverview: false };
    const discord = { shortcuts: [], notifications: true };

    expect(DeviceSettingsSchema.parse({ ...stored, features, discord })).toEqual({
      ...stored,
      hiddenSources: [],
      discord,
      agentNotifications: { waiting: true, failed: true, done: false, muted: [] },
    });
  });

  it('keeps each hidden source once and refuses an unknown one', () => {
    const parse = (hiddenSources: readonly string[]) =>
      DeviceSettingsPatchSchema.safeParse({ hiddenSources });

    expect(parse(['mail', 'slack', 'mail']).data).toEqual({ hiddenSources: ['slack', 'mail'] });
    expect(parse(['jira']).success).toBe(false);
    expect(DeviceSettingsPatchSchema.parse({ theme: 'dark' })).toEqual({ theme: 'dark' });
  });

  it('hides and shows one source without touching the others', () => {
    const hidden = withSourceHidden({ hiddenSources: ['mail'] }, 't3', true);

    expect(hidden).toEqual(['t3', 'mail']);
    expect(withSourceHidden({ hiddenSources: hidden }, 't3', true)).toEqual(hidden);
    expect(withSourceHidden({ hiddenSources: hidden }, 'mail', false)).toEqual(['t3']);
  });

  it('enables chat only in local mode with Slack visible', () => {
    expect(isChatEnabled({ mode: 'local', hiddenSources: [] })).toBe(true);
    expect(isChatEnabled({ mode: 'local', hiddenSources: ['slack'] })).toBe(false);
    expect(isChatEnabled({ mode: 'synced', hiddenSources: [] })).toBe(false);
    expect(isChatEnabled({ mode: null, hiddenSources: [] })).toBe(false);
  });

  it('runs the agent overview for the visible agent sources and the launcher with T3 Code', () => {
    expect(visibleAgentSources({ hiddenSources: ['t3', 'mail'] })).toEqual(['hermes', 'paperclip']);
    expect(isAgentOverviewEnabled({ hiddenSources: ['t3', 'hermes'] })).toBe(true);
    expect(isAgentOverviewEnabled({ hiddenSources: ['t3', 'hermes', 'paperclip'] })).toBe(false);
    expect(isLauncherEnabled({ hiddenSources: ['hermes'] })).toBe(true);
    expect(isLauncherEnabled({ hiddenSources: ['t3'] })).toBe(false);
  });

  it.each([
    [[], true],
    [['discord' as const], false],
    [['t3' as const], false],
    [['slack' as const], true],
  ])('launches from Discord with %j hidden: %s', (hiddenSources, enabled) => {
    expect(isDiscordLaunchEnabled({ hiddenSources })).toBe(enabled);
  });
});
