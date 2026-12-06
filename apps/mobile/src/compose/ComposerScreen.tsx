import { type ComposerSession, isReply } from '@relay/client/mobile';
import { type FocusEvent, useId, useRef } from 'react';
import { DemoBadge } from '../shell/DemoBadge';
import { useModalSurface } from '../shell/modal-surfaces';
import { useReturnToOpener } from '../shell/use-return-to-opener';
import { useMobileUi } from '../state/mobile-ui-store';
import { DiscardDialog } from './DiscardDialog';
import { FieldNote } from './FieldNote';
import { RecipientField } from './RecipientField';
import { SenderField } from './SenderField';
import { MAYBE_SENT_WARNING } from './send-texts';
import { useComposer } from './use-composer';
import { focusField, useComposerFocus } from './use-composer-focus';

export function ComposerScreen({ opened }: { readonly opened: ComposerSession }) {
  const id = useId();
  const layer = useModalSurface();
  const lastField = useRef<HTMLElement>(null);
  const closeComposer = useMobileUi((state) => state.closeComposer);
  const maybeSent = useMobileUi((state) => state.composerMaybeSent);
  const composer = useComposer(opened);
  const { session, problem } = composer;
  const { content } = session;
  const fields = useComposerFocus(opened, problem);
  useReturnToOpener();
  const subjectProblem = problem?.field === 'subject' ? problem.message : null;
  const rememberField = ({ target }: FocusEvent<HTMLElement>) => {
    lastField.current = target;
  };
  return (
    <div ref={layer} className="m-composer" role="region" aria-labelledby={`${id}-title`}>
      <DemoBadge />
      <header className="m-composer-head">
        <button type="button" className="m-composer-close" onClick={composer.close}>
          Zavrieť
        </button>
        <h1 id={`${id}-title`}>{isReply(session) ? 'Odpoveď' : 'Nový mail'}</h1>
        <button
          type="button"
          className="m-composer-send"
          disabled={composer.sender === null}
          onClick={composer.submit}
        >
          Odoslať
        </button>
      </header>
      {maybeSent ? (
        <FieldNote className="m-composer-warning" role="status" text={MAYBE_SENT_WARNING} />
      ) : null}
      <div ref={fields.area} className="m-composer-fields" onFocus={rememberField}>
        <SenderField
          accounts={composer.accounts}
          accountId={content.accountId}
          sender={composer.sender}
          onChange={composer.changeSender}
        />
        <RecipientField
          field={fields.recipients}
          to={content.to}
          text={session.recipientText}
          problem={problem?.field === 'recipients' ? problem.message : null}
          onChange={composer.changeRecipients}
          onNext={() => {
            focusField(fields.subject);
          }}
        />
        <div className="m-field">
          <label htmlFor={`${id}-subject`}>Predmet</label>
          <input
            ref={fields.subject}
            id={`${id}-subject`}
            type="text"
            inputMode="text"
            autoCapitalize="sentences"
            autoComplete="off"
            autoCorrect="on"
            spellCheck
            enterKeyHint="next"
            aria-required="true"
            aria-invalid={subjectProblem === null ? undefined : true}
            aria-describedby={subjectProblem === null ? undefined : `${id}-note`}
            value={content.subject}
            onChange={(event) => {
              composer.changeSubject(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) {
                return;
              }
              event.preventDefault();
              focusField(fields.body);
            }}
          />
          {subjectProblem === null ? null : <FieldNote id={`${id}-note`} text={subjectProblem} />}
        </div>
        <div className="m-composer-body">
          <label htmlFor={`${id}-body`}>Text</label>
          <textarea
            ref={fields.body}
            id={`${id}-body`}
            inputMode="text"
            autoCapitalize="sentences"
            autoCorrect="on"
            spellCheck
            enterKeyHint="enter"
            value={content.body}
            onChange={(event) => {
              composer.changeBody(event.target.value);
            }}
          />
        </div>
      </div>
      {composer.discarding ? (
        <DiscardDialog
          returnTo={lastField}
          onKeep={composer.keepWriting}
          onDiscard={closeComposer}
        />
      ) : null}
    </div>
  );
}
