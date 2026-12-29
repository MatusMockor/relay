import { useThreadList } from '@relay/client/react';
import { type AnchorRect, Toast } from '@relay/ui';
import { undoLast, useToastStore } from '../../state/toast-store';
import { setUi, useUiStore } from '../../state/ui-store';
import { ComposeHost } from '../compose/ComposeSheet';
import { AccountMenu } from '../folders/AccountMenu';
import { LabelHost } from '../labels/LabelHost';
import { LauncherHost } from '../launcher/LauncherHost';
import { MoveHost } from '../mail/MoveHost';
import { selectScope } from '../mail/navigation';
import { useAccountsModel } from '../mail/use-accounts-model';
import { CommandPalette } from '../palette/CommandPalette';
import { ReminderHost } from '../reminders/ReminderHost';
import { RuleFromMailHost } from '../rule-from-mail/RuleFromMailHost';
import { SearchPalette } from '../search/SearchPalette';
import { SettingsSheet } from '../settings/SettingsSheet';
import { ShortcutsSheet } from '../shortcuts/ShortcutsSheet';

function AccountsPopover({ anchor }: { readonly anchor: AnchorRect }) {
  const scope = useUiStore((state) => state.scope);
  const model = useAccountsModel();
  const inbox = useThreadList({ view: 'inbox' });
  const unread = (id: string) =>
    (inbox.data?.items ?? []).filter(
      (thread) => thread.unread && (id === 'all' || thread.accountId === id),
    ).length;
  return (
    <AccountMenu
      anchor={anchor}
      title="Účty"
      accounts={model.accounts}
      current={scope}
      withAll={model.multi}
      unread={unread}
      onClose={() => {
        setUi({ overlay: null });
      }}
      onPick={(id) => {
        selectScope(id === 'all' ? 'all' : (model.byId.get(id)?.id ?? 'all'));
      }}
      onAdd={() => {
        setUi({ overlay: { kind: 'settings', section: 'accounts', adding: true } });
      }}
    />
  );
}

export function OverlayHost() {
  const overlay = useUiStore((state) => state.overlay);
  const { toast, failure } = useToastStore();
  return (
    <>
      {overlay?.kind === 'palette' ? <CommandPalette /> : null}
      {overlay?.kind === 'search' ? <SearchPalette /> : null}
      {overlay?.kind === 'shortcuts' ? <ShortcutsSheet /> : null}
      {overlay?.kind === 'settings' ? (
        <SettingsSheet section={overlay.section} adding={overlay.adding} />
      ) : null}
      {overlay?.kind === 'compose' ? <ComposeHost /> : null}
      {overlay?.kind === 'remind' ? <ReminderHost /> : null}
      {overlay?.kind === 'move' ? <MoveHost /> : null}
      {overlay?.kind === 'labels' ? <LabelHost /> : null}
      {overlay?.kind === 'ruleFromMail' ? <RuleFromMailHost /> : null}
      {overlay?.kind === 'accounts' ? <AccountsPopover anchor={overlay.anchor} /> : null}
      <LauncherHost />
      <div className="toasts">
        {failure === null ? null : <Toast key={failure.id} message={failure.message} />}
        {toast === null ? null : (
          <Toast
            key={toast.id}
            message={toast.message}
            onUndo={toast.undo ? undoLast : undefined}
          />
        )}
      </div>
    </>
  );
}
