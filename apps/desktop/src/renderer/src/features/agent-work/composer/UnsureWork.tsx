import type { AgentWorkRef } from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { checkWork } from './deliver-work';
import { finishReason, keepReasonAsMessage } from './reason-draft';
import { missingFilesOf } from './sent-work';
import {
  clearWorkComposer,
  patchWorkComposer,
  type WorkComposerState,
  type WorkSend,
} from './work-composer-store';

type Uncertain = Extract<WorkSend, { readonly kind: 'uncertain' }>;

const CHECK_TEXT: Readonly<Record<Uncertain['check'], string>> = {
  none: 'Najprv skontroluj, či správa dorazila.',
  checking: 'Zisťujem, či správa dorazila…',
  missing: 'V histórii nie je potvrdenie, že dorazila.',
  gone: 'Požiadavka už na odpoveď nečaká a v histórii nie je potvrdenie, že tvoj text dorazil.',
  failed: 'Overiť sa to nepodarilo, zdroj neodpovedá.',
};
const NEW_MESSAGE = 'Ako nová správa môže prísť dvakrát.';
const SENT_ELSEWHERE =
  'Správa patrí inému nastaveniu zdroja, do tohto ju Relay znova nepošle. Text ostáva tu a dá sa poslať len ako nová správa.';

const repeatText = ({ note }: WorkComposerState, source: string): string =>
  note === null
    ? `Opakovanie pošle tú istú správu, ${source} ju nezdvojí.`
    : 'Opakovanie pošle to isté rozhodnutie.';

const filesText = (names: readonly string[]): string =>
  `Na opakovanie prilož tie isté súbory: ${names.join(', ')}.`;

const explanationOf = ({ check, message }: Uncertain, source: string): string =>
  check === 'none'
    ? (message ?? `${source} nepotvrdil, či správa odišla. ${CHECK_TEXT.none}`)
    : CHECK_TEXT[check];

const discard = ({ note }: WorkComposerState, work: AgentWorkRef): void => {
  if (note === null) {
    clearWorkComposer(work);
    return;
  }
  finishReason(work);
};

const writeAnew = ({ note }: WorkComposerState, work: AgentWorkRef): void => {
  if (note === null) {
    patchWorkComposer(work, { send: { kind: 'idle' } });
    return;
  }
  keepReasonAsMessage(work);
};

export interface UnsureWorkProps {
  readonly state: WorkComposerState;
  readonly send: Uncertain;
  readonly stale: boolean;
  readonly elsewhere: boolean;
  readonly canResend: boolean;
  readonly onResend: () => void;
}

export function UnsureWork({
  state,
  send,
  stale,
  elsewhere,
  canResend,
  onResend,
}: UnsureWorkProps) {
  const opened = useOpenedWork();
  const { work } = opened;
  const { requestKey } = send.attempt;
  const source = SOURCE_NAME[work.source];
  const missing = missingFilesOf(state).map(({ name }) => name);
  const checked = elsewhere || send.check === 'missing' || send.check === 'gone';
  const repeatable = send.check === 'missing' && !elsewhere && !stale;
  const replaceable = checked && (!repeatable || missing.length > 0);
  const sentences = [
    elsewhere ? SENT_ELSEWHERE : explanationOf(send, source),
    ...(repeatable ? [repeatText(state, source)] : []),
    ...(repeatable && missing.length > 0 ? [filesText(missing)] : []),
    ...(replaceable && !elsewhere ? [NEW_MESSAGE] : []),
  ];
  return (
    <div className="cm-unsure" role="alert">
      <p>
        <b>Neisté odoslanie.</b> {sentences.join(' ')}
      </p>
      <div className="cm-unsure-f">
        <ActButton
          meaning={meaningOf('discard', requestKey)}
          onClick={() => {
            discard(state, work);
          }}
        >
          Odišla, zahodiť text
        </ActButton>
        {repeatable ? (
          <ActButton
            meaning={meaningOf('resend', requestKey)}
            disabled={!canResend}
            onClick={onResend}
          >
            Poslať znova
          </ActButton>
        ) : null}
        {replaceable ? (
          <ActButton
            meaning={meaningOf('anew', requestKey)}
            onClick={() => {
              writeAnew(state, work);
            }}
          >
            Napísať ako novú
          </ActButton>
        ) : null}
        {checked ? null : (
          <ActButton
            meaning={meaningOf('check', requestKey)}
            disabled={send.check === 'checking'}
            onClick={() => {
              void checkWork(opened);
            }}
          >
            {send.check === 'checking' ? 'Kontrolujem…' : 'Skontrolovať'}
          </ActButton>
        )}
      </div>
    </div>
  );
}
