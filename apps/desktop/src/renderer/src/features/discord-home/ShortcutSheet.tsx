import { Button, Sheet } from '@relay/ui';
import { ConnectInput } from '../settings/task-systems/ConnectInput';
import { type ShortcutFormInput, useShortcutForm } from './use-shortcut-form';

export function ShortcutSheet(props: ShortcutFormInput) {
  const { onClose, shortcut } = props;
  const { bind, remove, saving, submit } = useShortcutForm(props);
  const title = shortcut === null ? 'Pridať skratku' : 'Upraviť skratku';
  return (
    <Sheet label={title} className="dh-sheet" onClose={onClose}>
      <h3>{title}</h3>
      <form
        className="ts-form"
        aria-label={title}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <ConnectInput
          label="Odkaz alebo ID servera"
          placeholder="https://discord.com/channels/…"
          autoFocus
          {...bind('serverId')}
        />
        <ConnectInput label="ID kanála (nepovinné)" {...bind('channelId')} />
        <ConnectInput label="Názov" placeholder="Komunita" maxLength={100} {...bind('label')} />
        <div className="dh-acts">
          <Button type="submit" variant="primary" disabled={saving}>
            {shortcut === null ? 'Pridať' : 'Uložiť'}
          </Button>
          <Button onClick={onClose}>Zrušiť</Button>
          {shortcut === null ? null : (
            <Button
              variant="danger"
              className="dh-remove"
              disabled={saving}
              onClick={() => {
                void remove();
              }}
            >
              Odstrániť
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
