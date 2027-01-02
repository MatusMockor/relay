import { type AgentSourceKind, MAX_AGENT_WORK_TEXT } from '@relay/shared';
import { Button } from '@relay/ui';
import { SOURCE_NAME } from '../agents/source-meta';
import { WorkFiles } from './files/WorkFiles';
import { manageSources } from './HiddenAttempt';
import { closeNewWork } from './open-new-work';
import { WorkFooter } from './WorkFooter';
import { WorkText } from './WorkText';

export interface UnplacedDraftProps {
  readonly source: AgentSourceKind;
}

export function UnplacedDraft({ source }: UnplacedDraftProps) {
  return (
    <div className="lch-form">
      <p className="nw-bad" role="status">
        {`${SOURCE_NAME[source]} je skrytý. Vyber, komu má zadanie ísť.`}
      </p>
      <WorkText placeholder="Opíš, čo treba spraviť." maxLength={MAX_AGENT_WORK_TEXT}>
        <WorkFiles />
      </WorkText>
      <WorkFooter onCancel={closeNewWork}>
        <Button onClick={manageSources}>Spravovať zdroje</Button>
      </WorkFooter>
    </div>
  );
}
