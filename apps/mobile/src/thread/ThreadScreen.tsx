import { describeError, isNotFound } from '@relay/client';
import { useMarkRead, useThreadLoad } from '@relay/client/react';
import { Icon } from '@relay/ui';
import { useRef } from 'react';
import { ListStatus } from '../mail/ListStatus';
import { DemoBadge } from '../shell/DemoBadge';
import { useModalSurface } from '../shell/modal-surfaces';
import { useReturnToOpener } from '../shell/use-return-to-opener';
import { useTapGuard } from '../shell/use-tap-guard';
import { type OpenedThread, useMobileUi } from '../state/mobile-ui-store';
import { toastStore } from '../state/toast-store';
import { backTarget } from './back-target';
import { EdgeBack } from './EdgeBack';
import { ThreadContent } from './ThreadContent';
import { useOpeningFocus } from './use-opening-focus';

export function ThreadScreen({ threadId, origin }: OpenedThread) {
  const view = useMobileUi((state) => state.view);
  const closeThread = useMobileUi((state) => state.closeThread);
  const heading = useRef<HTMLHeadingElement>(null);
  const layer = useModalSurface();
  const guardTap = useTapGuard(useMobileUi((state) => state.composer !== null));
  const { data, error, isFetching, refetch } = useThreadLoad(threadId);
  const detail = isNotFound(error) ? null : (data ?? null);
  useReturnToOpener();
  useOpeningFocus(layer, heading, detail !== null);
  useMarkRead(threadId, isFetching ? null : (detail?.thread ?? null), toastStore.show);
  const failed = error !== null && !isFetching;
  return (
    <div
      ref={layer}
      className="m-thread"
      role="region"
      aria-label="Konverzácia"
      tabIndex={-1}
      onClickCapture={guardTap}
    >
      <DemoBadge />
      <header className="m-thread-head">
        <button
          type="button"
          className="m-back"
          aria-label={`Späť na ${backTarget(origin, view)}`}
          onClick={closeThread}
        >
          <Icon name="back" size={24} />
        </button>
      </header>
      {detail === null ? (
        <ListStatus
          text={failed ? describeError(error) : 'Načítavam konverzáciu…'}
          loading={!failed}
          onRetry={
            failed
              ? () => {
                  void refetch();
                }
              : undefined
          }
        />
      ) : (
        <ThreadContent detail={detail} origin={origin} heading={heading} />
      )}
      <EdgeBack layer={layer} onBack={closeThread} />
    </div>
  );
}
