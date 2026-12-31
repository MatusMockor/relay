import { MailPreview } from './MailPreview';
import { MessagePreview } from './MessagePreview';
import type { NextItem } from './next-item';
import { useNextListStore } from './next-list-store';
import { RunPreview } from './RunPreview';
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
  const shown = useNextListStore((state) => state.shown);
  const open = useOpenNext();
  if (shown === null) {
    return <p className="nx-none">Keď tu niečo pribudne, uvidíš tu detail.</p>;
  }
  const { item, now } = shown;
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
