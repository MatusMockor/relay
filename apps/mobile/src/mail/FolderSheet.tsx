import { MAIL_VIEWS, type MailView } from '@relay/client/mobile';
import { FolderIcon } from '@relay/ui';
import { Sheet } from '../shell/Sheet';
import { useMobileUi } from '../state/mobile-ui-store';
import { MAIL_VIEW_META } from './mail-views';
import { SheetChoice } from './SheetChoice';

export function FolderSheet({ onClose }: { readonly onClose: () => void }) {
  const selected = useMobileUi((state) => state.view);
  const selectView = useMobileUi((state) => state.selectView);
  const choose = (view: MailView) => {
    if (view !== selected) {
      selectView(view);
    }
    onClose();
  };
  return (
    <Sheet title="Priečinok" onClose={onClose}>
      {MAIL_VIEWS.map((view) => (
        <SheetChoice
          key={view}
          icon={<FolderIcon name={MAIL_VIEW_META[view].icon} />}
          label={MAIL_VIEW_META[view].label}
          selected={view === selected}
          onSelect={() => {
            choose(view);
          }}
        />
      ))}
    </Sheet>
  );
}
