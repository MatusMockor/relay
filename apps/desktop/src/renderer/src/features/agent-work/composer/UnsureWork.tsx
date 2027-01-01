import { Button } from '@relay/ui';
import { SOURCE_NAME } from '../../agents/source-meta';
import { ActButton } from '../ActButton';
import { useOpenedWork } from '../work-context';
import { checkWork } from './deliver-work';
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

const repeatText = ({ note }: WorkComposerState, source: string): string =>
  note === null
    ? `Opakovanie pošle tú istú správu, ${source} ju nezdvojí.`
    : 'Opakovanie pošle to isté rozhodnutie.';

const explanationOf = ({ check, message }: Uncertain, source: string): string =>
  check === 'none'
    ? (message ?? `${source} nepotvrdil, či správa odišla. ${CHECK_TEXT.none}`)
    : CHECK_TEXT[check];

export interface UnsureWorkProps {
  readonly state: WorkComposerState;
  readonly send: Uncertain;
  readonly stale: boolean;
  readonly canResend: boolean;
  readonly onResend: () => void;
}

export function UnsureWork({ state, send, stale, canResend, onResend }: UnsureWorkProps) {
  const opened = useOpenedWork();
  const { work } = opened;
  const checked = send.check === 'missing' || send.check === 'gone';
  const lost = state.lostFiles.length > 0;
  const repeatable = send.check === 'missing' && !lost && !stale;
  return (
    <div className="cm-unsure" role="alert">
      <p>
        <b>Neisté odoslanie.</b> {explanationOf(send, SOURCE_NAME[work.source])}
        {lost ? ` Prílohy sa nezachovali: ${state.lostFiles.join(', ')}.` : null}
        {repeatable ? ` ${repeatText(state, SOURCE_NAME[work.source])}` : null}
        {checked && !repeatable ? ` ${NEW_MESSAGE}` : null}
      </p>
      <div className="cm-unsure-f">
        <Button
          key="discard"
          onClick={() => {
            clearWorkComposer(work);
          }}
        >
          Odišla, zahodiť text
        </Button>
        {repeatable ? (
          <ActButton key="resend" disabled={!canResend} onClick={onResend}>
            Poslať znova
          </ActButton>
        ) : null}
        {checked && !repeatable ? (
          <ActButton
            key="anew"
            onClick={() => {
              patchWorkComposer(work, { send: { kind: 'idle' }, note: null });
            }}
          >
            Napísať ako novú
          </ActButton>
        ) : null}
        {checked ? null : (
          <ActButton
            key="check"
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
