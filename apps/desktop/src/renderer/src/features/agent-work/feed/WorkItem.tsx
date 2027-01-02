import { hm, messageTimeLabel } from '@relay/client';
import { Avatar, cx } from '@relay/ui';
import { type KeyboardEvent, memo } from 'react';
import { AuthorLine } from '../../messenger/message/AuthorLine';
import { MeAvatar } from '../../shell/MeAvatar';
import { Markdown } from '../markdown/Markdown';
import { Assignment } from './Assignment';
import { DocumentCard } from './DocumentCard';
import type { WorkContent, WorkItemRow } from './feed-rows';
import { StepLine, WorkingLine } from './StepLine';
import { assignmentToggleOf } from './use-item-toggles';
import { WorkFiles } from './WorkFiles';

export interface ItemToggles {
  readonly isOpen: (key: string) => boolean;
  readonly toggle: (key: string) => void;
}

export interface WorkItemProps {
  readonly row: WorkItemRow;
  readonly active: boolean;
  readonly now: Date;
  readonly toggles: ItemToggles;
  readonly onActivate: (key: string) => void;
  readonly onItemKey: (event: KeyboardEvent, key: string) => void;
}

const clockOf = (at: string | null): string => (at === null ? '' : hm(new Date(at)));

function ItemSide({ row }: Pick<WorkItemProps, 'row'>) {
  const { author, at, grouped } = row;
  if (grouped) {
    return at === null ? null : <time dateTime={at}>{clockOf(at)}</time>;
  }
  return author.kind === 'me' ? <MeAvatar /> : <Avatar name={author.name} />;
}

function ItemContent({
  content,
  row,
  toggles,
}: Pick<WorkItemProps, 'row' | 'toggles'> & { readonly content: WorkContent }) {
  if (content.kind === 'document') {
    return <DocumentCard document={content} />;
  }
  if (row.assignment) {
    const key = assignmentToggleOf(content.id);
    return (
      <Assignment
        text={content.markdown}
        expanded={toggles.isOpen(key)}
        onToggle={() => {
          toggles.toggle(key);
        }}
      />
    );
  }
  if (content.streaming && content.markdown.trim() === '') {
    return row.steps.length === 0 ? <WorkingLine /> : null;
  }
  return content.markdown.trim() === '' ? null : <Markdown text={content.markdown} />;
}

const labelOf = ({ author, at }: WorkItemRow, now: Date): string => {
  const name = author.kind === 'me' ? 'Ty' : author.name;
  return at === null ? name : `${name}, ${messageTimeLabel(at, now)}`;
};

function WorkItemRowView({ row, active, now, toggles, onActivate, onItemKey }: WorkItemProps) {
  const { key, author, at, grouped, steps, content } = row;
  const stepsKey = `steps:${key}`;
  return (
    <article
      className={cx('cm', grouped && 'grouped')}
      data-message={key}
      tabIndex={active ? 0 : -1}
      aria-label={labelOf(row, now)}
      aria-busy={content?.kind === 'message' && content.streaming ? true : undefined}
      onFocus={() => {
        onActivate(key);
      }}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget) {
          onItemKey(event, key);
        }
      }}
    >
      <div className="cm-side">
        <ItemSide row={row} />
      </div>
      <div className="cm-main">
        {grouped ? null : (
          <AuthorLine
            name={author.name}
            isOwn={author.kind === 'me'}
            at={at}
            time={clockOf(at)}
            now={now}
          />
        )}
        {steps.length === 0 ? null : (
          <StepLine
            steps={steps}
            expanded={toggles.isOpen(stepsKey)}
            onToggle={() => {
              toggles.toggle(stepsKey);
            }}
          />
        )}
        {row.waiting ? <WorkingLine /> : null}
        {content === null ? null : <ItemContent content={content} row={row} toggles={toggles} />}
        {content?.kind === 'message' ? <WorkFiles files={content.files} /> : null}
      </div>
    </article>
  );
}

export const WorkItem = memo(WorkItemRowView);
