import { describeWhen, remindPresets } from '@relay/client';
import { subjectWithKeyOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { Icon } from '@relay/ui';
import { useState } from 'react';
import { useDependencies } from '../composition/dependencies-context';
import { Sheet } from '../shell/Sheet';
import { SheetChoice } from './SheetChoice';

export interface ReminderSheetProps {
  readonly thread: ThreadSummary;
  readonly onPick: (at: Date) => void;
  readonly onClose: () => void;
}

export function ReminderSheet({ thread, onPick, onClose }: ReminderSheetProps) {
  const { now } = useDependencies();
  const [openedAt] = useState(now);
  const [presets] = useState(() => remindPresets(openedAt));
  return (
    <Sheet title="Pripomenúť" onClose={onClose}>
      <p className="m-sheet-subject">{subjectWithKeyOf(thread)}</p>
      {presets.map(({ label, date }) => {
        const { short, phrase } = describeWhen(date, openedAt);
        return (
          <SheetChoice
            key={label}
            icon={<Icon name="clock" size={22} />}
            label={label}
            detail={short}
            spokenLabel={`${label}, ${phrase}`}
            onSelect={() => {
              onPick(date);
              onClose();
            }}
          />
        );
      })}
    </Sheet>
  );
}
