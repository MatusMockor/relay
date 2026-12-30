import { useUiStore } from '../../state/ui-store';
import { MailPreview } from './MailPreview';
import { MessagePreview } from './MessagePreview';
import type { NextItem } from './next-item';
import { useNextListStore } from './next-list-store';
import { selectedNextKey } from './next-selection';
import { RunPreview } from './RunPreview';
import { useNextList } from './use-next-list';
import { useOpenNext } from './use-open-next';

interface ItemPreviewProps {
  readonly item: NextItem;
  readonly now: Date;
  readonly onOpen: () => void;
}

function ItemPreview({ item, now, onOpen }: ItemPreviewProps) {
  if (item.kind === 'message') {
    return <MessagePreview item={item} now={now} onOpen={onOpen} />;
  }
  if (item.kind === 'run') {
    return <RunPreview item={item} now={now} onOpen={onOpen} />;
  }
  return <MailPreview item={item} now={now} onOpen={onOpen} />;
}

export function NextPreview() {
  const { items, now } = useNextList();
  const chosen = useUiStore((state) => state.nextKey);
  const order = useNextListStore((state) => state.order);
  const open = useOpenNext();
  const selected = selectedNextKey(
    chosen,
    order,
    items.map(({ key }) => key),
  );
  const item = items.find(({ key }) => key === selected);
  if (item === undefined) {
    return <p className="nx-none">Keď tu niečo pribudne, uvidíš tu detail.</p>;
  }
  return (
    <div className="nx-preview">
      <ItemPreview
        key={item.key}
        item={item}
        now={now}
        onOpen={() => {
          open(item);
        }}
      />
    </div>
  );
}
