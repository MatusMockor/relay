import { UncertainSends } from './UncertainSends';
import { UnsentMails } from './UnsentMails';
import { useJournalView } from './use-journal-view';

export function JournalRows() {
  const view = useJournalView();
  return (
    <>
      <UncertainSends view={view} />
      <UnsentMails view={view} />
    </>
  );
}
