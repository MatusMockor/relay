import type { AccountScope, RecipientKind } from '@relay/client';
import { queryKeys, useClient } from '@relay/client/react';
import type { Draft, DraftContent } from '@relay/shared';
import { Sheet } from '@relay/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { MOD } from '../../lib/platform-keys';
import { createDraftWriter } from '../../state/draft-writer';
import { showToast } from '../../state/toast-store';
import { type ComposeInit, setUi, useUiStore } from '../../state/ui-store';
import { rectOf } from '../folders/rect';
import { useMailActions } from '../mail/MailActionsProvider';
import { AiBar, BusyOverlay } from './AiBar';
import { AttachmentChips } from './attachments/AttachmentChips';
import { filesOf, inputsFromFiles } from './attachments/attachment-inputs';
import { readyAttachments } from './attachments/compose-attachment';
import { useComposeAttachments } from './attachments/use-compose-attachments';
import { useFileDrop } from './attachments/use-file-drop';
import { ComposeFooter } from './ComposeFooter';
import { ComposeHeader } from './ComposeHeader';
import { ComposePopups, type Popup } from './ComposePopups';
import { composeContent, composeStart } from './compose-start';
import { AI_BUSY, composeProblem } from './compose-validation';
import { RECIPIENT_INPUT_IDS } from './recipients/compose-recipients';
import { RecipientRows } from './recipients/RecipientRows';
import { useAttachmentPicker } from './use-attachment-picker';
import { useComposeAi } from './use-compose-ai';
import { useComposeClose } from './use-compose-close';
import { useComposeDraft } from './use-compose-draft';
import { useComposeSaving } from './use-compose-saving';
import { useComposeSender } from './use-compose-sender';
import { composeShortcut } from './compose-shortcuts';
import { usePublishRecipient } from './use-publish-recipient';
import { SubjectField } from './SubjectField';
import { SubjectWarningBar } from './subject-warning/SubjectWarningBar';
import { useComposeSend } from './use-compose-send';

function ComposeForm({
  init,
  scope,
}: {
  readonly init: ComposeInit;
  readonly scope: AccountScope;
}) {
  const sender = useComposeSender(init, scope);
  const client = useClient();
  const queryClient = useQueryClient();
  const actions = useMailActions();
  const [opened] = useState(
    () =>
      init.opened ??
      queryClient
        .getQueryData<Draft[]>(queryKeys.drafts())
        ?.find((draft) => draft.id === init.draftId),
  );
  const [start] = useState(() => composeStart(init, opened));
  const [recipients, setRecipients] = useState(start.recipients);
  usePublishRecipient(recipients.to);
  const [visible, setVisible] = useState(start.visible);
  const [subject, setSubject] = useState(start.subject);
  const [body, setBody] = useState(start.body);
  const [saving, setSaving] = useState(false);
  const [popup, setPopup] = useState<Popup>(null);
  const expanded = useUiStore((state) => state.composeExpanded);
  const [writer] = useState(
    () => init.writer ?? createDraftWriter(client, queryClient, opened ?? null),
  );
  const draft = useComposeDraft(writer);
  const contentWith = (attachments: Draft['attachments']): DraftContent | null =>
    sender.id === undefined
      ? null
      : composeContent({ accountId: sender.id, recipients, subject, body, attachments, init });
  const attachments = useComposeAttachments({
    initial: start.attachments,
    ensureDraft: () => draft.ensure(() => contentWith([])),
  });
  const content = () => contentWith(readyAttachments(attachments.items));
  const ai = useComposeAi({
    body,
    setBody,
    saving,
    recipientName: recipients.to[0]?.address.name ?? null,
  });
  const picker = useAttachmentPicker(attachments);
  const drop = useFileDrop((files) => {
    attachments.add(inputsFromFiles(files));
  });
  const forwarded = useRef(false);
  useEffect(() => {
    if (forwarded.current || init.forward === undefined || init.forward.attachmentCount === 0) {
      return;
    }
    forwarded.current = true;
    attachments.forward(init.forward.messageId, init.forward.attachmentCount);
  });
  useComposeSaving({
    draft,
    content,
    blank: body.trim() === '' && subject.trim() === '',
    saving,
    senderGone: sender.gone,
    changes: [recipients, subject, body, sender.id],
  });
  const close = () => {
    setUi((state) =>
      state.overlay?.kind === 'compose' && state.overlay.init === init ? { overlay: null } : {},
    );
  };
  const saveAndClose = useComposeClose({
    draft,
    content,
    empty: body.trim() === '' && subject.trim() === '' && attachments.items.length === 0,
    unsavable: sender.gone || sender.id === undefined ? sender.problem : null,
    text: JSON.stringify([recipients, subject, body, attachments.items.map(({ key }) => key)]),
    keepsDraft: init.draftId !== undefined,
    saving,
    setSaving,
    close,
  });
  const validate = (): DraftContent | null => {
    if (saving) {
      return null;
    }
    if (ai.busy) {
      showToast(AI_BUSY);
      return null;
    }
    const problem = composeProblem({
      recipients,
      attachments: attachments.items,
      removing: attachments.removing,
    });
    if (problem !== null) {
      showToast(problem);
      return null;
    }
    if (sender.problem !== null) {
      showToast(sender.problem);
      return null;
    }
    return content();
  };
  const reveal = (kind: RecipientKind) => {
    setVisible((current) => new Set([...current, kind]));
    setTimeout(() => document.getElementById(RECIPIENT_INPUT_IDS[kind])?.focus(), 0);
  };
  const sending = useComposeSend({
    subject,
    validate,
    openSchedule: (button) => {
      setPopup({ kind: 'schedule', anchor: rectOf(button) });
    },
    closePopup: () => {
      setPopup(null);
    },
    deliver: (ready, date) => {
      draft.cancelScheduled();
      actions.compose.sendNew(ready, { ...init, writer }, date);
      close();
    },
  });
  const onKey = composeShortcut({
    send: sending.warned ? sending.sendAnyway : sending.askSend,
    schedule: sending.scheduleFromKeys,
    dismissWarning: sending.warned ? sending.backToSubject : null,
    reveal,
    attach: picker.pick,
    ai,
  });
  return (
    <Sheet
      label="Nová správa"
      className={expanded ? 'nm full' : 'nm'}
      onClose={saveAndClose}
      onKey={onKey}
    >
      <div
        className="nm-drop"
        {...drop.handlers}
        onPaste={(event) => {
          const files = filesOf(event.clipboardData.files);
          if (files.length > 0) {
            event.preventDefault();
            attachments.add(inputsFromFiles(files));
          }
        }}
      >
        <ComposeHeader
          title={init.draftId === undefined ? 'Nová správa' : 'Koncept'}
          account={sender.account}
          senderGone={sender.gone}
          onClose={saveAndClose}
          onPickAccount={(button) => {
            setPopup({ kind: 'from', anchor: rectOf(button) });
          }}
        />
        <RecipientRows
          recipients={recipients}
          visible={visible}
          readOnly={saving}
          autoFocus={recipients.to.length === 0}
          onChange={(kind, entries) => {
            if (!saving) {
              setRecipients((current) => ({ ...current, [kind]: entries }));
            }
          }}
          onReveal={reveal}
          onDone={() => {
            document.getElementById('nm-subj')?.focus();
          }}
        />
        <SubjectField
          value={subject}
          readOnly={saving}
          onChange={(value) => {
            if (!saving) {
              setSubject(value);
              sending.subjectChanged();
            }
          }}
        />
        <div className={`cmp-b${ai.busy ? ' busy' : ''}`}>
          <textarea
            id="nm-t"
            placeholder={`Napíš správu, alebo nechaj AI: ${MOD}J`}
            aria-label="Text správy"
            readOnly={ai.busy || saving}
            value={body}
            onChange={(event) => {
              if (!saving) {
                setBody(event.target.value);
              }
            }}
          />
          {ai.busy ? <BusyOverlay label={ai.empty ? 'Píšem…' : 'Upravujem…'} /> : null}
        </div>
        <AttachmentChips items={attachments.items} onRemove={attachments.remove} />
        {ai.open ? <AiBar {...ai.bar} /> : null}
        {sending.warned ? (
          <SubjectWarningBar onBack={sending.backToSubject} onSend={sending.sendAnyway} />
        ) : null}
        <ComposeFooter
          empty={ai.empty}
          onAi={ai.toggle}
          onAttach={picker.pick}
          onSchedule={sending.askSchedule}
          onSend={sending.askSend}
        />
        {picker.fallback}
        {drop.active ? <div className="nm-drop-hint">Pusti súbory sem a priložia sa</div> : null}
      </div>
      <ComposePopups
        popup={popup}
        accountId={sender.id}
        onClose={() => {
          setPopup(null);
        }}
        onAccount={sender.pick}
        onSend={sending.send}
      />
    </Sheet>
  );
}

export function ComposeHost() {
  const overlay = useUiStore((state) => state.overlay);
  if (overlay?.kind !== 'compose') {
    return null;
  }
  const { init, scope } = overlay;
  return <ComposeForm key={init.draftId ?? 'new'} init={init} scope={scope} />;
}
