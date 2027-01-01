import { Button, Icon } from '@relay/ui';
import { useAppContext } from '../../../data/hooks/services-context';
import { Markdown } from '../markdown/Markdown';
import { useWorkRun } from '../runs/use-work-runs';
import { SOURCE_WORDS } from '../source-words';
import { useOpenedWork } from '../work-context';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';

export function ElsewhereRequest({ request, blocked }: RequestProps<'elsewhere'>) {
  const { platform } = useAppContext();
  const { work } = useOpenedWork();
  const url = useWorkRun(work)?.url ?? null;
  const words = SOURCE_WORDS[work.source];
  return (
    <RequestBar
      requestId={request.id}
      label={words.solveThere}
      blocked={blocked}
      text={
        <>
          {request.text.includes(words.there) ? null : <p className="fg">{words.solveThere}</p>}
          {request.text.trim() === '' ? null : <Markdown text={request.text} />}
        </>
      }
    >
      {url === null ? undefined : (
        <Button
          onClick={() => {
            platform.openExternal(url);
          }}
        >
          <Icon name="external" size={14} />
          {words.openThere}
        </Button>
      )}
    </RequestBar>
  );
}
