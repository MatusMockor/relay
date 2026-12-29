import { describeError } from '@relay/client';
import type { DiscordShortcut } from '@relay/shared';
import { Button } from '@relay/ui';
import { useDeviceFeatures } from '../../../data/hooks/use-device-features';
import { useSaveDeviceSettings } from '../../../data/hooks/use-device-settings';
import { useDiscordShortcuts } from '../../../data/hooks/use-discord-shortcuts';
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
  const save = useSaveDeviceSettings();
  const store = async (next: readonly DiscordShortcut[], message: string): Promise<boolean> => {
    try {
      await save({ discord: { shortcuts: [...next] } });
      showToast(message);
      return true;
    } catch (error) {
      showToast(describeError(error));
      return false;
    }
  };
  return (
    <>
      <SectionHeader title="Discord">
        Skratky na servery a kanály. Relay otvára oficiálny web Discordu, správy nečíta ani
        neukladá.
      </SectionHeader>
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
  return useDeviceFeatures().discord ? <DiscordSettings /> : <SourceOff title="Discord" />;
}
