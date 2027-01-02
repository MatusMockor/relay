import type { AgentWorkMessage } from '@relay/shared';
import { useId, useMemo } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { dayAndTime } from '../../agents/run-time';
import { plainStartOf } from '../markdown/plain-text';

export interface WorkMessageBlockProps {
  readonly title: string;
  readonly message: AgentWorkMessage;
  readonly onOpen: () => void;
}

const WRITING_TEXT = 'Ešte píše…';

export function WorkMessageBlock({ title, message, onOpen }: WorkMessageBlockProps) {
  const titleId = useId();
  const now = useAppContext().now?.() ?? new Date();
  const { markdown, streaming, at } = message;
  const text = useMemo(() => plainStartOf(markdown), [markdown]);
  const moment = at === null ? null : dayAndTime(at, now);
  return (
    <section className="aw-more aw-over" aria-labelledby={titleId}>
      <h3>
        <span id={titleId}>{title}</span>
        <span className="aw-over-at">{streaming ? WRITING_TEXT : moment}</span>
      </h3>
      <button type="button" aria-describedby={titleId} onClick={onOpen}>
        <span className="aw-over-t">{text}</span>
      </button>
    </section>
  );
}
