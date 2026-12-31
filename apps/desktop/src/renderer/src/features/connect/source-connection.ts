import type { SettingsSection, SourceKey } from '@relay/shared';
import { setUi } from '../../state/ui-store';
import { type SourceReport, type SourceReports, useSourceReports } from './source-reports';

export type SourceConnection = 'connected' | 'missing' | 'unavailable';

export type SourceConnections = Record<SourceKey, SourceConnection>;

const SETUP_SECTION: Readonly<Record<SourceKey, SettingsSection>> = {
  slack: 'messenger',
  discord: 'discord',
  t3: 't3',
  hermes: 'hermes',
  paperclip: 'paperclip',
  mail: 'accounts',
};

const eachSource = <Value>(
  reports: SourceReports,
  read: (report: SourceReport) => Value,
): Record<SourceKey, Value> => ({
  slack: read(reports.slack),
  discord: read(reports.discord),
  t3: read(reports.t3),
  hermes: read(reports.hermes),
  paperclip: read(reports.paperclip),
  mail: read(reports.mail),
});

const isKnown = (report: SourceReport): report is SourceConnection =>
  report !== 'loading' && report !== 'failed';

export const useSourceConnections = (): SourceConnections =>
  eachSource(useSourceReports(), (report) => (isKnown(report) ? report : 'missing'));

export const useSourceConnectionsKnown = (): Record<SourceKey, boolean> =>
  eachSource(useSourceReports(), isKnown);

const openSection = (key: SourceKey, adding: boolean): void => {
  setUi({ overlay: { kind: 'settings', section: SETUP_SECTION[key], adding } });
};

export const openSourceSetup = (key: SourceKey): void => {
  openSection(key, true);
};

export const openSourceSettings = (key: SourceKey): void => {
  openSection(key, false);
};
