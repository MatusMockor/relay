import type { SourceKey } from '@relay/shared';
import { FolderIcon, Icon, Spark, type StrokeIconName } from '@relay/ui';
import type { ReactNode } from 'react';
import type { SettingsSection } from '../../state/ui-store';
import { SourceLogo } from '../connect/SourceLogo';
import { SOURCE_LABEL } from '../sources/source-names';

export interface SettingsEntry {
  readonly section: SettingsSection;
  readonly label: string;
  readonly icon: ReactNode;
  readonly nested?: boolean;
}

export interface SettingsNavGroup {
  readonly title: string;
  readonly entries: readonly SettingsEntry[];
}

const entry = (section: SettingsSection, label: string, icon: StrokeIconName): SettingsEntry => ({
  section,
  label,
  icon: <Icon name={icon} />,
});

const source = (section: SettingsSection, key: SourceKey): SettingsEntry => ({
  section,
  label: SOURCE_LABEL[key],
  icon: <SourceLogo source={key} size={16} />,
});

export const SETTINGS_GROUPS: readonly SettingsNavGroup[] = [
  {
    title: 'Účet',
    entries: [
      entry('server', 'Server', 'server'),
      entry('account', 'Relay účet', 'user'),
      entry('devices', 'Zariadenia', 'device'),
      entry('accounts', 'Účty', 'inbox'),
    ],
  },
  {
    title: 'Zdroje',
    entries: [
      source('messenger', 'slack'),
      source('discord', 'discord'),
      { section: 'discordLaunch', label: 'Spúšťanie z Discordu', icon: null, nested: true },
      source('t3', 't3'),
      source('hermes', 'hermes'),
      source('paperclip', 'paperclip'),
    ],
  },
  {
    title: 'Pošta',
    entries: [
      entry('splits', 'Split Inbox', 'columns'),
      { section: 'labels', label: 'Štítky', icon: <FolderIcon name="label" /> },
      entry('automations', 'Automatizácie', 'bolt'),
      entry('jira', 'Jira', 'check'),
      { section: 'taskSystems', label: 'Task systémy', icon: <FolderIcon name="task" /> },
      entry('sync', 'Synchronizácia', 'refresh'),
      entry('calendars', 'Kalendáre', 'calendar'),
    ],
  },
  {
    title: 'Aplikácia',
    entries: [
      entry('notifications', 'Notifikácie', 'bell'),
      { section: 'ai', label: 'AI', icon: <Spark /> },
      entry('look', 'Vzhľad', 'palette'),
      entry('keys', 'Klávesové skratky', 'keyboard'),
      entry('about', 'O aplikácii', 'info'),
    ],
  },
];
