import { describeError } from '@relay/client';
import type { DiscordSettingsPatch, DiscordShortcut } from '@relay/shared';
import { Button, Switch } from '@relay/ui';
import { useSaveDeviceSettings } from '../../../data/hooks/use-device-settings';
import { useDiscordSettings, useDiscordShortcuts } from '../../../data/hooks/use-discord-shortcuts';
import { useSourceVisible } from '../../../data/hooks/use-source-visibility';
import { showToast } from '../../../state/toast-store';
import { DiscordShortcutForm } from '../discord/DiscordShortcutForm';
import { SectionHeader } from '../SectionHeader';
import { SettingRow } from '../SettingRow';
import { SettingsGroup } from '../SettingsGroup';
import { SourceOff } from '../SourceOff';

const placeOf = ({ serverId, channelId }: DiscordShortcut): string =>
  channelId === null ? `Server ${serverId}` : `Server ${serverId}, kanál ${channelId}`;

function DiscordSettings() {
  const shortcuts = useDiscordShortcuts();
  const { notifications } = useDiscordSettings();
  const save = useSaveDeviceSettings();
  const patch = async (discord: DiscordSettingsPatch, message: string): Promise<boolean> => {
    try {
      await save({ discord });
      showToast(message);
      return true;
    } catch (error) {
      showToast(describeError(error));
      return false;
    }
  };
  const store = (next: readonly DiscordShortcut[], message: string): Promise<boolean> =>
    patch({ shortcuts: [...next] }, message);
  return (
    <>
      <SectionHeader title="Discord">
        Skratky na servery a kanály. Relay otvára oficiálny web Discordu, správy nečíta ani
        neukladá.
      </SectionHeader>
      <SettingRow
        title="Upozornenia z Discordu"
        description="Discord otvorený v Relay smie posielať systémové oznámenia. Zmena platí hneď."
      >
        <Switch
          label="Upozornenia z Discordu"
          checked={notifications}
          onChange={(next) => {
            void patch(
              { notifications: next },
              next ? 'Upozornenia z Discordu sú zapnuté' : 'Upozornenia z Discordu sú vypnuté',
            );
          }}
        />
      </SettingRow>
      {shortcuts.length === 0 ? null : <SettingsGroup title="Skratky" />}
      {shortcuts.map((shortcut) => (
        <SettingRow key={shortcut.id} title={shortcut.label} description={placeOf(shortcut)}>
          <Button
            variant="danger"
            aria-label={`Odstrániť ${shortcut.label}`}
            onClick={() => {
              void store(
                shortcuts.filter((item) => item.id !== shortcut.id),
                `Skratka ${shortcut.label} je odstránená`,
              );
            }}
          >
            Odstrániť
          </Button>
        </SettingRow>
      ))}
      <SettingsGroup title="Nová skratka" />
      <DiscordShortcutForm
        shortcuts={shortcuts}
        onAdd={(shortcut) =>
          store([...shortcuts, shortcut], `Skratka ${shortcut.label} je pridaná`)
        }
      />
    </>
  );
}

export function DiscordSection() {
  return useSourceVisible('discord') ? (
    <DiscordSettings />
  ) : (
    <SourceOff title="Discord" sources={['discord']} />
  );
}
