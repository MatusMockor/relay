import type { AgentWorkDocumentCard } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import { setUi } from '../../../state/ui-store';
import { Markdown } from '../markdown/Markdown';

export function DocumentCard({ document }: { readonly document: AgentWorkDocumentCard }) {
  return (
    <section className="aw-doc" aria-label={document.title}>
      <header>
        <Icon name="quote" size={14} />
        <b>{document.title}</b>
        <Button
          aria-label={`Otvoriť celé: ${document.title}`}
          onClick={() => {
            setUi({ workDocument: document.key });
          }}
        >
          Otvoriť celé
        </Button>
      </header>
      {document.excerpt.trim() === '' ? null : <Markdown text={document.excerpt} />}
    </section>
  );
}
