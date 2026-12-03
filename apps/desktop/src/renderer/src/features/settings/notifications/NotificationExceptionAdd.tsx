import type { NotificationExceptionMode, NotificationExceptionTarget } from '@relay/shared';
import { Button } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { ConditionSelect } from '../automations/ConditionControls';
import {
  EXCEPTION_KINDS,
  EXCEPTION_MODES,
  type ExceptionKind,
  KIND_LABELS,
  MODE_LABELS,
} from './exception-copy';
import type { ExceptionCatalog } from './exception-display';
import { exceptionTargetOf, INVALID_TARGET_TEXT } from './exception-target';
import { ExceptionValuePicker } from './ExceptionValuePicker';

export interface NotificationExceptionAddProps {
  readonly catalog: ExceptionCatalog;
  readonly onAdd: (
    target: NotificationExceptionTarget,
    mode: NotificationExceptionMode,
    onSaved: () => void,
  ) => void;
}

export function NotificationExceptionAdd({ catalog, onAdd }: NotificationExceptionAddProps) {
  const [kind, setKind] = useState<ExceptionKind>('folder');
  const [value, setValue] = useState('');
  const [mode, setMode] = useState<NotificationExceptionMode>('never');
  const target = exceptionTargetOf(kind, value, catalog);
  const draft = kind === 'sender' || target !== null ? value : '';
  const add = () => {
    if (target === null) {
      showToast(INVALID_TARGET_TEXT[kind]);
      return;
    }
    onAdd(target, mode, () => {
      setValue('');
    });
  };
  return (
    <div className="ntf-add" role="group" aria-label="Nová výnimka">
      <ConditionSelect<ExceptionKind>
        label="Druh výnimky"
        value={kind}
        options={EXCEPTION_KINDS}
        labels={KIND_LABELS}
        disabled={false}
        onChange={(next) => {
          setKind(next);
          setValue('');
        }}
      />
      <ExceptionValuePicker kind={kind} value={draft} catalog={catalog} onChange={setValue} />
      <ConditionSelect<NotificationExceptionMode>
        label="Režim výnimky"
        value={mode}
        options={EXCEPTION_MODES}
        labels={MODE_LABELS}
        disabled={false}
        onChange={setMode}
      />
      <Button onClick={add}>Pridať</Button>
    </div>
  );
}
