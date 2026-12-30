import { listTimeLabel } from '@relay/client';
import type { DiscordShortcut } from '@relay/shared';
import { Icon, Status } from '@relay/ui';
import { t3RunId } from '../agents/t3-thread';
import { useOpenT3Thread } from '../agents/use-open-t3-thread';
import {
  checkFailure,
  checkMeta,
  checkStatus,
  checkTitle,
  checkUrl,
  OUTDATED_LABEL,
} from '../discord-checks/discord-check-labels';
import type { JoinedDiscordCheck } from '../discord-checks/discord-check-state';

export interface CheckRowProps {
  readonly joined: JoinedDiscordCheck;
  readonly shortcuts: readonly DiscordShortcut[];
  readonly now: Date;
}

function CheckCells({ joined, now, shortcuts }: CheckRowProps) {
  const { startedAt } = joined.check;
  const failure = checkFailure(joined);
  const meta = checkMeta(joined, shortcuts);
  return (
    <>
      <Icon name="robot" />
      <span className="dh-name">
        <b>{checkTitle(joined)}</b>
        {meta === '' ? null : <small>{meta}</small>}
        {failure === null ? null : <small className="dh-why">{failure}</small>}
      </span>
      {joined.outdated ? <span className="chip">{OUTDATED_LABEL}</span> : null}
      <Status {...checkStatus(joined)} />
      <time dateTime={startedAt}>{listTimeLabel(startedAt, now)}</time>
    </>
  );
}

export function CheckRow(props: CheckRowProps) {
  const openThread = useOpenT3Thread();
  const { outcome } = props.joined.check;
  const url = checkUrl(props.joined);
  if (url === null || outcome.status === 'failed') {
    return (
      <li className="dh-row">
        <CheckCells {...props} />
      </li>
    );
  }
  return (
    <li>
      <a
        className="dh-row"
        href={url}
        rel="noopener noreferrer"
        title="Otvoriť vlákno v T3 Code"
        onClick={(event) => {
          event.preventDefault();
          openThread({ runId: t3RunId(outcome), url });
        }}
      >
        <CheckCells {...props} />
      </a>
    </li>
  );
}
