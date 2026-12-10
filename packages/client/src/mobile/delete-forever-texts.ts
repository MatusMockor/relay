import type { ThreadDeletion } from '@relay/shared';

export const DELETE_FOREVER_LABEL = 'Vymazať natrvalo';
export const DELETE_FOREVER_HINT = 'Nedá sa vrátiť späť.';
export const DELETE_FOREVER_TITLE = 'Vymazať natrvalo?';
export const DELETE_FOREVER_MESSAGE =
  'Správy tejto konverzácie v koši a v spame sa natrvalo vymažú zo servera aj z telefónu. ' +
  'Správy v iných priečinkoch, napríklad tvoje odpovede v Odoslaných, zostanú. ' +
  'Túto akciu nie je možné vrátiť späť.';
export const DELETE_FOREVER_CANCEL = 'Zrušiť';
export const DELETE_FOREVER_PROGRESS = 'Mažem natrvalo...';
export const DELETED_FOREVER = 'Vymazané natrvalo';
export const DELETED_UNCONFIRMED = `${DELETED_FOREVER}. Pri niektorých správach to server nepotvrdil.`;
export const DELETED_PARTLY = `${DELETED_FOREVER}. Niektoré správy zostali.`;

export const deletedForeverText = ({ kept, unknown }: ThreadDeletion): string => {
  if (unknown > 0) {
    return DELETED_UNCONFIRMED;
  }
  if (kept > 0) {
    return DELETED_PARTLY;
  }
  return DELETED_FOREVER;
};
