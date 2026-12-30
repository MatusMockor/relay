import { rovingIndex } from '@relay/ui';
import type { KeyboardEvent } from 'react';
import { useSessionStore } from '../../session/session-store';
import type { SettingsSection } from '../../state/ui-store';
import { SETTINGS_GROUPS, type SettingsEntry } from './settings-groups';
import { StorageNote } from './StorageNote';
import { type SectionState, useSectionStates } from './use-section-states';

export const SETTINGS_PANEL_ID = 'settings-panel';

export const settingsTabId = (section: SettingsSection): string => `settings-tab-${section}`;

const stateId = (section: SettingsSection): string => `${settingsTabId(section)}-state`;

export interface SettingsNavProps {
  readonly section: SettingsSection;
  readonly onSelect: (section: SettingsSection) => void;
}

interface SettingsTabProps {
  readonly entry: SettingsEntry;
  readonly selected: boolean;
  readonly state: SectionState | undefined;
  readonly onSelect: (section: SettingsSection) => void;
}

function SettingsTab({ entry, selected, state, onSelect }: SettingsTabProps) {
  const { section, label, icon, nested = false } = entry;
  const className = [selected ? 'on' : '', nested ? 'sub' : ''].filter(Boolean).join(' ');
  return (
    <button
      id={settingsTabId(section)}
      type="button"
      role="tab"
      className={className === '' ? undefined : className}
      title={state?.label}
      aria-selected={selected}
      aria-controls={SETTINGS_PANEL_ID}
      aria-describedby={state === undefined ? undefined : stateId(section)}
      tabIndex={selected ? 0 : -1}
      onClick={() => {
        onSelect(section);
      }}
    >
      {icon}
      {label}
      {state === undefined ? null : (
        <span id={stateId(section)} className={`sh-state ${state.tone}`} aria-hidden="true">
          <span className="sr-only">{state.label}</span>
        </span>
      )}
    </button>
  );
}

export function SettingsNav({ section, onSelect }: SettingsNavProps) {
  const synced = useSessionStore((state) => state.services?.mode === 'synced');
  const states = useSectionStates();
  const groups = SETTINGS_GROUPS.map(({ title, entries }) => ({
    title,
    entries: entries.filter((entry) => entry.section !== 'devices' || synced),
  }));
  const order = groups.flatMap(({ entries }) => entries.map((entry) => entry.section));
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = rovingIndex(event.key, order.indexOf(section), order.length, true);
    const next = target === null ? undefined : order[target];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    onSelect(next);
    document.getElementById(settingsTabId(next))?.focus();
  };
  return (
    <div className="sh-nav">
      <h3>Nastavenia</h3>
      <div
        className="sh-tabs"
        role="tablist"
        aria-orientation="vertical"
        aria-label="Sekcie nastavení"
        onKeyDown={onKeyDown}
      >
        {groups.map(({ title, entries }) => (
          <div className="sh-grp" role="none" key={title}>
            <h5 aria-hidden="true">{title}</h5>
            {entries.map((entry) => (
              <SettingsTab
                key={entry.section}
                entry={entry}
                selected={entry.section === section}
                state={states[entry.section]}
                onSelect={onSelect}
              />
            ))}
          </div>
        ))}
      </div>
      <StorageNote />
    </div>
  );
}
