import type { APIButtonComponent } from '@discordjs/core';
import type { LaunchDraft } from '../draft/launch-draft';
import { button } from './components';
import { controlId } from './control-id';

export const CANCEL_LABEL = 'Zrušiť';

export const cancelButton = ({
  id: draftId,
  revision,
}: Pick<LaunchDraft, 'id' | 'revision'>): APIButtonComponent =>
  button({
    label: CANCEL_LABEL,
    customId: controlId({ draftId, revision, control: 'cancel' }),
  });
