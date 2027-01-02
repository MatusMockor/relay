import { Button, Icon } from '@relay/ui';
import { type ReactNode, useEffect, useRef } from 'react';
import { setUi } from '../../../state/ui-store';
import { SOURCE_WORDS } from '../source-words';
import { useOpenedWork } from '../work-context';

const close = (): void => {
  setUi({ workDocument: null });
};

export interface WorkPageProps {
  readonly title: string;
  readonly moment: string | null;
  readonly children: ReactNode;
}

export function WorkPage({ title, moment, children }: WorkPageProps) {
  const { work } = useOpenedWork();
  const pane = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    pane.current?.focus();
    return () => {
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body && opener instanceof HTMLElement) {
          opener.focus({ preventScroll: true });
        }
      });
    };
  }, []);
  return (
    <section ref={pane} className="aw-page" tabIndex={-1} aria-label={title}>
      <header className="cm-head">
        <Button onClick={close}>
          <Icon name="arrowLeft" size={14} />
          {SOURCE_WORDS[work.source].back}
        </Button>
        <h2 title={title}>{title}</h2>
        {moment === null ? null : <p className="cm-topic">{moment}</p>}
      </header>
      <div className="aw-page-b">{children}</div>
    </section>
  );
}
