import type { LauncherDraft } from '@relay/shared';

const SENT_AT = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'medium', timeStyle: 'short' });

export function LauncherPreview({ draft }: { readonly draft: LauncherDraft }) {
  return (
    <section className="lch-prev" aria-label="Text pre agenta" tabIndex={0}>
      {draft.place === null ? null : <h4>{draft.place}</h4>}
      {draft.omittedMessages === 0 ? null : (
        <p className="lch-note">
          Vynechané staršie správy: {draft.omittedMessages}. Agent sa o nich dozvie, text neuvidí.
        </p>
      )}
      {draft.messages.map((message) => (
        <article key={message.id}>
          <header>
            <b>{message.author}</b>
            <time dateTime={message.sentAt}>{SENT_AT.format(new Date(message.sentAt))}</time>
          </header>
          <p>{message.text}</p>
          {message.attachments.length === 0 ? null : (
            <p className="lch-note">Prílohy: {message.attachments.join(', ')}</p>
          )}
        </article>
      ))}
    </section>
  );
}
